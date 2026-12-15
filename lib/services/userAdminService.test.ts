// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { closeDb, getDb } from '@/lib/db/client';
import { saveSmtpSettings, clearSmtpSettings } from '@/lib/services/mailService';
import { createTestUser } from '@/test/users';
import { deleteUser } from './accountService';
import {
  disableUser, enableUser, isDisabled, isSignupOpen, listUsers, setRoles, setSignupOpen, UserAdminError,
} from './userAdminService';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gait-useradmin-'));
  process.env.GAIT_DATA_DIR = dir;
});
afterEach(() => {
  closeDb();
  rmSync(dir, { recursive: true, force: true });
});

const ALL = ['content_admin', 'owner', 'student'] as const;
const db = () => getDb();
const rolesOf = (id: string) => (db().prepare('SELECT role FROM user_roles WHERE user_id = ? ORDER BY role').all(id) as { role: string }[]).map((r) => r.role);
const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (err) {
    return err instanceof UserAdminError ? err.code : String(err);
  }
  return 'no error';
};
const addSession = (userId: string, createdAt: string) =>
  db().prepare('INSERT INTO session (id, expiresAt, token, createdAt, updatedAt, userId) VALUES (?, ?, ?, ?, ?, ?)').run(
    `s-${createdAt}-${userId}`, '2999-01-01T00:00:00.000Z', `t-${createdAt}-${userId}`, createdAt, createdAt, userId,
  );

describe('listUsers', () => {
  it('lists email, name, roles, disabled and the last sign-in (latest session, or null)', async () => {
    const o = await createTestUser(db(), { roles: [...ALL], email: 'owner@example.com', name: 'Olga' });
    const s = await createTestUser(db(), { email: 'sam@example.com', name: 'Sam' });
    addSession(o.id, '2026-12-01T10:00:00.000Z');
    addSession(o.id, '2026-12-05T10:00:00.000Z');
    disableUser(db(), { actorId: o.id, userId: s.id });
    const users = listUsers(db());
    expect(users.map((u) => u.email)).toEqual(['owner@example.com', 'sam@example.com']);
    expect(users[0]).toMatchObject({ id: o.id, name: 'Olga', roles: [...ALL], disabled: false, lastSignIn: '2026-12-05T10:00:00.000Z' });
    expect(users[1]).toMatchObject({ roles: ['student'], disabled: true, lastSignIn: null });
  });
});

describe('setRoles', () => {
  it('keeps student whatever is sent, and replaces the other roles', async () => {
    const o = await createTestUser(db(), { roles: [...ALL] });
    const s = await createTestUser(db());
    setRoles(db(), { actorId: o.id, userId: s.id, roles: ['content_admin'] });
    expect(rolesOf(s.id)).toEqual(['content_admin', 'student']);
    setRoles(db(), { actorId: o.id, userId: s.id, roles: [] });
    expect(rolesOf(s.id)).toEqual(['student']);
    expect(code(() => setRoles(db(), { actorId: o.id, userId: s.id, roles: ['root' as never] }))).toBe('invalid_roles');
  });

  it('refuses to demote the last Owner, but allows it once another Owner exists', async () => {
    const o = await createTestUser(db(), { roles: [...ALL] });
    expect(code(() => setRoles(db(), { actorId: o.id, userId: o.id, roles: ['content_admin'] }))).toBe('last_owner');
    expect(rolesOf(o.id)).toEqual([...ALL]);
    const p = await createTestUser(db(), { roles: ['owner', 'student'] });
    setRoles(db(), { actorId: o.id, userId: o.id, roles: ['content_admin'] });
    expect(rolesOf(o.id)).toEqual(['content_admin', 'student']);
    expect(rolesOf(p.id)).toEqual(['owner', 'student']);
  });

  it('does not count a disabled Owner as the remaining Owner', async () => {
    const o = await createTestUser(db(), { roles: [...ALL] });
    const p = await createTestUser(db(), { roles: ['owner', 'student'] });
    disableUser(db(), { actorId: o.id, userId: p.id });
    expect(code(() => setRoles(db(), { actorId: o.id, userId: o.id, roles: [] }))).toBe('last_owner');
  });

  it('only an active Owner may change roles, and nobody can add roles to themselves', async () => {
    const o = await createTestUser(db(), { roles: [...ALL] });
    const admin = await createTestUser(db(), { roles: ['content_admin', 'student'] });
    const s = await createTestUser(db());
    expect(code(() => setRoles(db(), { actorId: admin.id, userId: s.id, roles: ['owner'] }))).toBe('not_owner');
    expect(code(() => setRoles(db(), { actorId: admin.id, userId: admin.id, roles: ['owner', 'content_admin'] }))).toBe('not_owner');
    expect(code(() => setRoles(db(), { actorId: s.id, userId: s.id, roles: ['owner'] }))).toBe('not_owner');
    expect(rolesOf(admin.id)).toEqual(['content_admin', 'student']);
    expect(rolesOf(s.id)).toEqual(['student']);
    // An Owner demoted to non-Owner can't put the role back on themselves.
    const p = await createTestUser(db(), { roles: ['owner', 'student'] });
    // An Owner without Content admin can't add it to themselves either (another Owner can).
    expect(code(() => setRoles(db(), { actorId: p.id, userId: p.id, roles: ['owner', 'content_admin'] }))).toBe('self');
    expect(rolesOf(p.id)).toEqual(['owner', 'student']);
    setRoles(db(), { actorId: p.id, userId: p.id, roles: [] });
    expect(code(() => setRoles(db(), { actorId: p.id, userId: p.id, roles: ['owner'] }))).toBe('not_owner');
    // A disabled Owner can't act.
    disableUser(db(), { actorId: o.id, userId: admin.id });
    const q = await createTestUser(db(), { roles: ['owner', 'student'] });
    disableUser(db(), { actorId: o.id, userId: q.id });
    expect(code(() => setRoles(db(), { actorId: q.id, userId: s.id, roles: ['owner'] }))).toBe('not_owner');
  });

  it('answers not_found for an unknown user', async () => {
    const o = await createTestUser(db(), { roles: [...ALL] });
    expect(code(() => setRoles(db(), { actorId: o.id, userId: 'nobody', roles: [] }))).toBe('not_found');
  });
});

describe('disable and enable', () => {
  it('disabling deletes every session at once; enabling lets the user in again', async () => {
    const o = await createTestUser(db(), { roles: [...ALL] });
    const s = await createTestUser(db());
    addSession(s.id, '2026-12-01T10:00:00.000Z');
    addSession(o.id, '2026-12-01T10:00:00.000Z');
    disableUser(db(), { actorId: o.id, userId: s.id });
    expect(isDisabled(db(), s.id)).toBe(true);
    expect(db().prepare('SELECT COUNT(*) AS n FROM session WHERE userId = ?').get(s.id)).toEqual({ n: 0 });
    expect(db().prepare('SELECT COUNT(*) AS n FROM session WHERE userId = ?').get(o.id)).toEqual({ n: 1 });
    enableUser(db(), { actorId: o.id, userId: s.id });
    expect(isDisabled(db(), s.id)).toBe(false);
  });

  it('refuses disabling yourself, a non-Owner actor, and an unknown user', async () => {
    const o = await createTestUser(db(), { roles: [...ALL] });
    const admin = await createTestUser(db(), { roles: ['content_admin', 'student'] });
    expect(code(() => disableUser(db(), { actorId: o.id, userId: o.id }))).toBe('self');
    expect(code(() => disableUser(db(), { actorId: admin.id, userId: o.id }))).toBe('not_owner');
    expect(code(() => disableUser(db(), { actorId: o.id, userId: 'nobody' }))).toBe('not_found');
    expect(isDisabled(db(), o.id)).toBe(false);
  });
});

describe('deleteUser', () => {
  it('refuses the last Owner and cascades for anyone else', async () => {
    const o = await createTestUser(db(), { roles: [...ALL] });
    const s = await createTestUser(db());
    addSession(s.id, '2026-12-01T10:00:00.000Z');
    expect(code(() => deleteUser(db(), o.id))).toBe('last_owner');
    deleteUser(db(), s.id);
    for (const t of ['session', 'account']) expect(db().prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE userId = ?`).get(s.id)).toEqual({ n: 0 });
    expect(db().prepare('SELECT COUNT(*) AS n FROM user_roles WHERE user_id = ?').get(s.id)).toEqual({ n: 0 });
    expect(code(() => deleteUser(db(), s.id))).toBe('not_found');
  });
});

describe('the open sign-up switch', () => {
  const SMTP = { host: 'smtp.example.org', port: 465, secure: true, user: '', password: '', from: 'n@example.org', to: 'o@example.org' };
  it('can only be turned on while email is set up, and counts as closed if email is removed later', () => {
    expect(isSignupOpen(db())).toBe(false);
    expect(code(() => setSignupOpen(db(), true))).toBe('email_not_set_up');
    saveSmtpSettings(db(), SMTP);
    setSignupOpen(db(), true);
    expect(isSignupOpen(db())).toBe(true);
    clearSmtpSettings(db());
    expect(isSignupOpen(db())).toBe(false);
    setSignupOpen(db(), false); // turning it off always works
    saveSmtpSettings(db(), SMTP);
    expect(isSignupOpen(db())).toBe(false);
  });
});
