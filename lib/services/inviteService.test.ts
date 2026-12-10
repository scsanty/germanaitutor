// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { closeDb, getDb } from '@/lib/db/client';
import { setAuthMailDeps } from '@/lib/auth/authEmail';
import { saveSmtpSettings } from '@/lib/services/mailService';
import { createTestUser } from '@/test/users';
import { consumeInvite, createInvite, findInvite, InviteInputError, listPendingInvites, markInviteUsedBy, revokeInvite } from './inviteService';

let dir: string;
const sendMail = vi.fn(async (_m: { to: string; subject: string; text: string }) => ({}));

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gait-invites-'));
  process.env.GAIT_DATA_DIR = dir;
  sendMail.mockReset();
  sendMail.mockImplementation(async () => ({}));
  setAuthMailDeps({ createTransport: (() => ({ sendMail })) as never });
});

afterEach(() => {
  setAuthMailDeps(null);
  closeDb();
  rmSync(dir, { recursive: true, force: true });
});

const SMTP = { host: 'smtp.example.org', port: 465, secure: true, user: '', password: '', from: 'nadoch@example.org', to: 'owner@example.org' };
const tokenOf = (url: string) => new URL(url).searchParams.get('invite')!;
const owner = () => createTestUser(getDb(), { roles: ['owner', 'content_admin', 'student'], email: 'owner@example.com' });

describe('createInvite', () => {
  it('gives a /signup link with a 32-byte token, stores only its SHA-256, and always includes student', async () => {
    const o = await owner();
    const { url, emailed } = await createInvite(getDb(), { roles: ['content_admin'], createdBy: o.id });
    expect(url.startsWith('http://localhost:3000/signup?invite=')).toBe(true);
    const token = tokenOf(url);
    expect(Buffer.from(token, 'base64url')).toHaveLength(32);
    expect(emailed).toBe(false);
    const row = getDb().prepare('SELECT * FROM invites').get() as Record<string, string | null>;
    expect(JSON.stringify(row)).not.toContain(token);
    expect(row.token_hash).toBe(createHash('sha256').update(token).digest('hex'));
    expect(JSON.parse(row.roles!)).toEqual(['content_admin', 'student']);
    expect(row.created_by).toBe(o.id);
    // 7 days by default.
    const days = (Date.parse(row.expires_at!) - Date.parse(row.created_at!)) / 86_400_000;
    expect(days).toBeCloseTo(7, 5);
  });

  it('refuses bad input: unknown roles, a bad email, an out-of-range expiry', async () => {
    const o = await owner();
    await expect(createInvite(getDb(), { roles: ['root' as never], createdBy: o.id })).rejects.toThrow(InviteInputError);
    await expect(createInvite(getDb(), { email: 'not-an-email', roles: [], createdBy: o.id })).rejects.toThrow(InviteInputError);
    await expect(createInvite(getDb(), { roles: [], expiresInDays: 0, createdBy: o.id })).rejects.toThrow(InviteInputError);
    await expect(createInvite(getDb(), { roles: [], expiresInDays: 31, createdBy: o.id })).rejects.toThrow(InviteInputError);
    expect(getDb().prepare('SELECT COUNT(*) AS n FROM invites').get()).toEqual({ n: 0 });
  });

  it('emails the link when an email is given and SMTP is set up, and binds the invite to that address', async () => {
    const o = await owner();
    saveSmtpSettings(getDb(), SMTP);
    const { url, emailed } = await createInvite(getDb(), { email: ' Ben@Example.com ', roles: [], createdBy: o.id });
    expect(emailed).toBe(true);
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail.mock.calls[0][0].to).toBe('ben@example.com');
    expect(sendMail.mock.calls[0][0].text).toContain(url);
    expect(findInvite(getDb(), tokenOf(url))).toMatchObject({ status: 'ok', invite: { email: 'ben@example.com', roles: ['student'] } });
  });

  it('still gives the link when the email fails, with the error for the Owner', async () => {
    const o = await owner();
    saveSmtpSettings(getDb(), SMTP);
    sendMail.mockRejectedValueOnce(new Error('connection refused'));
    const result = await createInvite(getDb(), { email: 'ben@example.com', roles: [], createdBy: o.id });
    expect(result).toMatchObject({ emailed: false, emailError: 'connection refused' });
    expect(findInvite(getDb(), tokenOf(result.url)).status).toBe('ok');
  });

  it('sends nothing without SMTP', async () => {
    const o = await owner();
    expect((await createInvite(getDb(), { email: 'ben@example.com', roles: [], createdBy: o.id })).emailed).toBe(false);
    expect(sendMail).not.toHaveBeenCalled();
  });
});

describe('consumeInvite', () => {
  it('works once: the second use is refused and findInvite says used', async () => {
    const o = await owner();
    const token = tokenOf((await createInvite(getDb(), { roles: ['owner'], createdBy: o.id })).url);
    expect(consumeInvite(getDb(), token)).toMatchObject({ email: null, roles: ['owner', 'student'] });
    expect(consumeInvite(getDb(), token)).toBeNull();
    expect(findInvite(getDb(), token).status).toBe('used');
  });

  it('refuses an expired invite', async () => {
    const o = await owner();
    const token = tokenOf((await createInvite(getDb(), { roles: [], expiresInDays: 1, createdBy: o.id })).url);
    const later = new Date(Date.now() + 86_400_000 + 1000);
    expect(findInvite(getDb(), token, later).status).toBe('expired');
    expect(consumeInvite(getDb(), token, later)).toBeNull();
    expect(consumeInvite(getDb(), token)).not.toBeNull(); // still valid before expiry
  });

  it('refuses an unknown or malformed token', () => {
    getDb();
    expect(findInvite(getDb(), 'nope').status).toBe('invalid');
    expect(consumeInvite(getDb(), 'nope')).toBeNull();
    expect(consumeInvite(getDb(), '')).toBeNull();
  });

  it('records who used it; a deleted user leaves the invite used', async () => {
    const o = await owner();
    const token = tokenOf((await createInvite(getDb(), { roles: [], createdBy: o.id })).url);
    const invite = consumeInvite(getDb(), token)!;
    const ben = await createTestUser(getDb(), { email: 'ben@example.com' });
    markInviteUsedBy(getDb(), invite.id, ben.id);
    expect(getDb().prepare('SELECT used_by FROM invites').get()).toEqual({ used_by: ben.id });
    getDb().prepare('DELETE FROM "user" WHERE id = ?').run(ben.id);
    expect(getDb().prepare('SELECT used_by, used_at IS NOT NULL AS used FROM invites').get()).toEqual({ used_by: null, used: 1 });
  });
});

describe('pending invites', () => {
  it('lists unused, unexpired invites without tokens, and revoking one makes its link invalid', async () => {
    const o = await owner();
    const a = await createInvite(getDb(), { email: 'a@example.com', roles: [], createdBy: o.id });
    const b = await createInvite(getDb(), { roles: ['content_admin'], createdBy: o.id });
    consumeInvite(getDb(), tokenOf(b.url));
    const pending = listPendingInvites(getDb());
    expect(pending).toHaveLength(1);
    expect(pending[0]).toMatchObject({ id: a.id, email: 'a@example.com', roles: ['student'] });
    expect(JSON.stringify(pending)).not.toContain('token');
    expect(revokeInvite(getDb(), a.id)).toBe(true);
    expect(findInvite(getDb(), tokenOf(a.url)).status).toBe('invalid');
    // A used invite can't be revoked (it stays as history).
    expect(revokeInvite(getDb(), b.id)).toBe(false);
  });
});
