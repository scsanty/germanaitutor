// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { closeDb, getDb } from '@/lib/db/client';
import { saveSmtpSettings } from '@/lib/services/mailService';
import { findInvite } from '@/lib/services/inviteService';
import { createTestUser, type TestUser } from '@/test/users';

vi.mock('@/lib/auth/session', async () => (await import('@/test/session')).sessionModuleMock());
import { mockSignedIn, mockSignedOut } from '@/test/session';
import { GET as listUsers } from './route';
import { PATCH as patchUser, DELETE as deleteUserRoute } from './[id]/route';
import { PUT as putSignup } from './signup/route';
import { GET as listInvites, POST as postInvite } from '../invites/route';
import { DELETE as revokeInviteRoute } from '../invites/[id]/route';

let dir: string;
let owner: TestUser;
beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'gait-admin-users-'));
  process.env.GAIT_DATA_DIR = dir;
  owner = await createTestUser(getDb(), { roles: ['owner', 'content_admin', 'student'], email: 'owner@example.com' });
  mockSignedIn(owner);
});
afterEach(() => {
  closeDb();
  rmSync(dir, { recursive: true, force: true });
});

const json = (method: string, body: unknown) =>
  new Request('http://localhost/api/admin/x', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const rolesOf = (id: string) => (getDb().prepare('SELECT role FROM user_roles WHERE user_id = ? ORDER BY role').all(id) as { role: string }[]).map((r) => r.role);

describe('Owner-only, checked on the server', () => {
  it('answers 401 signed out and 403 for a Content admin or student, on every route, changing nothing', async () => {
    const s = await createTestUser(getDb());
    for (const who of [null, { id: 'a', roles: ['content_admin', 'student'] as const }, { id: 'b', roles: ['student'] as const }]) {
      if (who) mockSignedIn({ ...who, roles: [...who.roles] });
      else mockSignedOut();
      const want = who ? 403 : 401;
      expect((await listUsers()).status).toBe(want);
      expect((await patchUser(json('PATCH', { roles: ['owner'] }), ctx(s.id))).status).toBe(want);
      expect((await deleteUserRoute(new Request('http://localhost'), ctx(s.id))).status).toBe(want);
      expect((await putSignup(json('PUT', { open: true }))).status).toBe(want);
      expect((await listInvites()).status).toBe(want);
      expect((await postInvite(json('POST', { roles: ['owner'] }))).status).toBe(want);
      expect((await revokeInviteRoute(new Request('http://localhost'), ctx('x'))).status).toBe(want);
    }
    expect(rolesOf(s.id)).toEqual(['student']);
    expect(getDb().prepare('SELECT COUNT(*) AS n FROM invites').get()).toEqual({ n: 0 });
  });
});

describe('/api/admin/users', () => {
  it('lists users with the sign-up switch and pending invites', async () => {
    await createTestUser(getDb(), { email: 'sam@example.com' });
    const res = await listUsers();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.users.map((u: { email: string }) => u.email)).toEqual(['owner@example.com', 'sam@example.com']);
    expect(body.signup).toEqual({ open: false, emailSetUp: false });
    expect(body.invites).toEqual([]);
  });

  it('changes roles, refuses the last Owner with a clear message, and refuses non-JSON', async () => {
    const s = await createTestUser(getDb());
    const res = await patchUser(json('PATCH', { roles: ['content_admin'] }), ctx(s.id));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, roles: ['content_admin', 'student'] });
    const last = await patchUser(json('PATCH', { roles: ['student'] }), ctx(owner.id));
    expect(last.status).toBe(409);
    expect(await last.json()).toMatchObject({ error: 'last_owner', message: expect.stringContaining('At least one Owner') });
    const form = new Request('http://localhost', { method: 'PATCH', headers: { 'Content-Type': 'text/plain' }, body: '{"roles":[]}' });
    expect((await patchUser(form, ctx(s.id))).status).toBe(415);
    expect((await patchUser(json('PATCH', { roles: ['root'] }), ctx(s.id))).status).toBe(400);
    expect((await patchUser(json('PATCH', { roles: [] }), ctx('nobody'))).status).toBe(404);
  });

  it('disables and enables; the Owner cannot disable themselves', async () => {
    const s = await createTestUser(getDb());
    expect((await patchUser(json('PATCH', { disabled: true }), ctx(s.id))).status).toBe(200);
    expect(getDb().prepare('SELECT COUNT(*) AS n FROM user_status WHERE user_id = ?').get(s.id)).toEqual({ n: 1 });
    expect((await patchUser(json('PATCH', { disabled: false }), ctx(s.id))).status).toBe(200);
    expect(getDb().prepare('SELECT COUNT(*) AS n FROM user_status').get()).toEqual({ n: 0 });
    expect((await patchUser(json('PATCH', { disabled: true }), ctx(owner.id))).status).toBe(409);
    expect((await patchUser(json('PATCH', {}), ctx(s.id))).status).toBe(400);
  });

  it('deletes a user, and refuses the last Owner', async () => {
    const s = await createTestUser(getDb());
    expect((await deleteUserRoute(new Request('http://localhost'), ctx(s.id))).status).toBe(200);
    expect(getDb().prepare('SELECT COUNT(*) AS n FROM "user" WHERE id = ?').get(s.id)).toEqual({ n: 0 });
    const res = await deleteUserRoute(new Request('http://localhost'), ctx(owner.id));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('last_owner');
  });

  it('turns open sign-up on only while email is set up', async () => {
    const refused = await putSignup(json('PUT', { open: true }));
    expect(refused.status).toBe(409);
    expect((await refused.json()).error).toBe('email_not_set_up');
    saveSmtpSettings(getDb(), { host: 'smtp.example.org', port: 465, secure: true, user: '', password: '', from: 'n@example.org', to: 'o@example.org' });
    expect((await putSignup(json('PUT', { open: true }))).status).toBe(200);
    expect((await (await listUsers()).json()).signup).toEqual({ open: true, emailSetUp: true });
    expect((await putSignup(json('PUT', { open: 'yes' }))).status).toBe(400);
  });
});

describe('/api/admin/invites', () => {
  it('creates an invite with a link, lists it, and revokes it', async () => {
    const res = await postInvite(json('POST', { email: 'ben@example.com', roles: ['content_admin'], expiresInDays: 3 }));
    expect(res.status).toBe(201);
    const created = await res.json();
    expect(created).toMatchObject({ emailed: false, url: expect.stringMatching(/^http:\/\/localhost:3000\/signup\?invite=/) });
    const token = new URL(created.url).searchParams.get('invite')!;
    expect(findInvite(getDb(), token).invite).toMatchObject({ email: 'ben@example.com', roles: ['content_admin', 'student'] });
    const pending = await (await listInvites()).json();
    expect(pending.invites).toHaveLength(1);
    expect(JSON.stringify(pending)).not.toContain(token);
    expect((await revokeInviteRoute(new Request('http://localhost'), ctx(created.id))).status).toBe(200);
    expect((await revokeInviteRoute(new Request('http://localhost'), ctx(created.id))).status).toBe(404);
    expect(findInvite(getDb(), token).status).toBe('invalid');
  });

  it('refuses bad input with the field', async () => {
    const res = await postInvite(json('POST', { email: 'nope', roles: [] }));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: 'invalid_input', field: 'email' });
    expect((await postInvite(json('POST', { roles: 'owner' }))).status).toBe(400);
  });
});
