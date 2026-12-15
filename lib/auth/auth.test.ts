// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Database from 'better-sqlite3';
import { chmodSync, copyFileSync, mkdtempSync, rmSync, statSync, existsSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getMigrations } from 'better-auth/db/migration';
import { closeDb, getDb, getDbPath } from '@/lib/db/client';
import { createTestUser } from '@/test/users';

let cookieHeader = '';
vi.mock('next/headers', () => ({ headers: async () => new Headers(cookieHeader ? { cookie: cookieHeader } : {}) }));

import { getAuth } from './auth';
import { setupOwner, SetupDoneError } from './setup';
import { AuthError, getCurrentUser, requireRole, requireUser, toAuthErrorResponse } from './session';

let dir: string;
const OWNER = { email: 'Owner@Example.com', password: 'correct horse battery', name: 'Olga Owner' };

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gait-auth-'));
  process.env.GAIT_DATA_DIR = dir;
  cookieHeader = '';
});

afterEach(() => {
  closeDb(); // also closes Better Auth's connection (onCloseDb)
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

// Signs in through Better Auth itself and keeps the session cookie for next/headers.
async function signIn(email: string, password: string): Promise<void> {
  const res = await getAuth().api.signInEmail({ body: { email, password }, asResponse: true });
  expect(res.status).toBe(200);
  cookieHeader = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
}

const AUTH_TABLES = ['user', 'session', 'account', 'verification', 'passkey'];
type Column = { name: string; type: string; notnull: number; pk: number };
type Index = { name: string; unique: number };

function shape(db: Database.Database) {
  return AUTH_TABLES.map((table) => ({
    table,
    columns: (db.pragma(`table_info("${table}")`) as Column[]).map((c) => `${c.name} ${c.type.toLowerCase()} notnull=${c.notnull} pk=${c.pk}`).sort(),
    indexes: (db.pragma(`index_list("${table}")`) as Index[])
      .map((i) => `${(db.pragma(`index_info("${i.name}")`) as { name: string }[]).map((c) => c.name).join(',')} unique=${i.unique}`)
      .sort(),
  }));
}

describe('Better Auth on our database (B6)', () => {
  it('has every table Better Auth expects, so its own migrations find nothing to do', async () => {
    const options = getAuth().options;
    const result = await getMigrations(options); // the passkey plugin is part of the live options (Task 2)
    expect(result.toBeCreated).toEqual([]);
    expect(result.toBeAdded).toEqual([]);
    expect(result.toBeAddedIndexes).toEqual([]);
    expect(result.unsafeChanges).toEqual([]);
    expect(result.schemaProblems).toEqual([]);
  });

  // getMigrations only spots missing tables and columns, so the shape is also compared with a database built
  // from Better Auth's own DDL: column types, NOT NULL, primary keys, and every index with its uniqueness.
  it('matches the schema Better Auth itself would create, column by column and index by index', async () => {
    const options = getAuth().options;
    const reference = new Database(':memory:');
    const { compileMigrations } = await getMigrations({ ...options, database: reference });
    reference.exec(await compileMigrations());
    expect(shape(getDb())).toEqual(shape(reference));
    reference.close();
  });

  it('has no open sign-up: Better Auth refuses to create a user (invite-only)', async () => {
    const res = await getAuth().handler(
      new Request('http://localhost:3000/api/auth/sign-up/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', origin: 'http://localhost:3000' },
        body: JSON.stringify({ email: 'walk-in@example.com', password: 'a long password', name: 'Walk In' }),
      }),
    );
    expect(res.ok).toBe(false);
    expect(getDb().prepare('SELECT COUNT(*) AS n FROM "user"').get()).toEqual({ n: 0 });
  });

  it('is memoized, and closeDb() drops it so the next call opens a new connection', () => {
    const first = getAuth();
    expect(getAuth()).toBe(first);
    closeDb();
    const second = getAuth();
    expect(second).not.toBe(first);
    expect(getAuth()).toBe(second);
  });

  it('is rebuilt after the database path changes', () => {
    const first = getAuth();
    closeDb();
    const other = mkdtempSync(join(tmpdir(), 'gait-auth-'));
    process.env.GAIT_DATA_DIR = other;
    try {
      expect(getAuth()).not.toBe(first);
    } finally {
      closeDb();
      rmSync(other, { recursive: true, force: true });
    }
  });

  it('creates auth.key in the data folder in development (S2)', () => {
    vi.stubEnv('BETTER_AUTH_SECRET', '');
    getAuth();
    const key = join(dir, 'auth.key');
    expect(existsSync(key)).toBe(true);
    expect(statSync(key).mode & 0o777).toBe(0o600);
  });

  it('refuses to start in production without BETTER_AUTH_SECRET, on first use only (S2)', () => {
    vi.stubEnv('BETTER_AUTH_SECRET', '');
    vi.stubEnv('NODE_ENV', 'production');
    expect(() => getAuth()).toThrow(/BETTER_AUTH_SECRET/);
    expect(existsSync(join(dir, 'auth.key'))).toBe(false);
  });
});

describe('setupOwner (B7)', () => {
  const count = (sql: string, ...args: unknown[]) => (getDb().prepare(sql).get(...args) as { n: number }).n;

  it('creates one verified Owner with three roles, who can then sign in', async () => {
    const { userId } = await setupOwner(OWNER);
    const user = getDb().prepare('SELECT email, name, emailVerified FROM "user" WHERE id = ?').get(userId);
    expect(user).toEqual({ email: 'owner@example.com', name: 'Olga Owner', emailVerified: 1 });
    const roles = getDb().prepare('SELECT role FROM user_roles WHERE user_id = ? ORDER BY role').all(userId);
    expect(roles).toEqual([{ role: 'content_admin' }, { role: 'owner' }, { role: 'student' }]);
    await signIn('owner@example.com', OWNER.password);
    const me = await getCurrentUser();
    expect(me).toMatchObject({ id: userId, email: 'owner@example.com', roles: ['content_admin', 'owner', 'student'] });
  });

  it('refuses a second setup', async () => {
    await setupOwner(OWNER);
    await expect(setupOwner({ ...OWNER, email: 'second@example.com' })).rejects.toThrow('Setup is already done');
    expect(count('SELECT COUNT(*) AS n FROM "user"')).toBe(1);
  });

  it('lets exactly one of two concurrent setups win', async () => {
    const results = await Promise.allSettled([setupOwner(OWNER), setupOwner({ ...OWNER, email: 'rival@example.com' })]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(SetupDoneError);
    expect(count('SELECT COUNT(*) AS n FROM "user"')).toBe(1);
    expect(count('SELECT COUNT(*) AS n FROM account')).toBe(1);
    expect(count('SELECT COUNT(*) AS n FROM user_roles')).toBe(3);
  });

  it('refuses a short password, a bad email and a blank name, creating nothing', async () => {
    await expect(setupOwner({ ...OWNER, password: 'short' })).rejects.toThrow(/password/i);
    await expect(setupOwner({ ...OWNER, email: 'not-an-email' })).rejects.toThrow(/email/i);
    await expect(setupOwner({ ...OWNER, name: '  ' })).rejects.toThrow(/name/i);
    expect(count('SELECT COUNT(*) AS n FROM "user"')).toBe(0);
  });
});

describe("Better Auth's own update-user holds the name rule (final review m7)", () => {
  const nameOf = (id: string) => (getDb().prepare('SELECT name FROM "user" WHERE id = ?').get(id) as { name: string }).name;
  const update = (name: unknown) =>
    getAuth().api.updateUser({ body: { name } as { name: string }, headers: new Headers({ cookie: cookieHeader }), asResponse: true });

  it('refuses a name over MAX_NAME_LENGTH or a blank one, and keeps the old name', async () => {
    const { userId } = await setupOwner(OWNER);
    await signIn('owner@example.com', OWNER.password);
    for (const bad of ['x'.repeat(101), '   ']) {
      const res = await update(bad);
      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({ code: 'INVALID_NAME' });
      expect(nameOf(userId)).toBe('Olga Owner');
    }
  });

  it('saves a valid name, trimmed, up to the limit', async () => {
    const { userId } = await setupOwner(OWNER);
    await signIn('owner@example.com', OWNER.password);
    expect((await update('  Olga Neu  ')).status).toBe(200);
    expect(nameOf(userId)).toBe('Olga Neu');
    expect((await update('y'.repeat(100))).status).toBe(200);
    expect(nameOf(userId)).toBe('y'.repeat(100));
  });
});

describe('session helpers', () => {
  it('signed out: getCurrentUser is null and requireUser/requireRole throw 401', async () => {
    expect(await getCurrentUser()).toBeNull();
    await expect(requireUser()).rejects.toMatchObject({ status: 401 });
    await expect(requireRole('owner')).rejects.toMatchObject({ status: 401 });
  });

  it('a signed-in student passes requireUser and gets 403 from requireRole("owner")', async () => {
    const student = await createTestUser(getDb(), { roles: ['student'], password: 'student password 1' });
    await signIn(student.email, 'student password 1');
    expect(await requireUser()).toMatchObject({ id: student.id, roles: ['student'] });
    expect(await requireRole('student')).toMatchObject({ id: student.id });
    const err = await requireRole('owner').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AuthError);
    expect((err as AuthError).status).toBe(403);
  });

  it('a garbage session cookie counts as signed out', async () => {
    cookieHeader = 'better-auth.session_token=forged.value';
    expect(await getCurrentUser()).toBeNull();
  });

  it('toAuthErrorResponse maps AuthError to JSON and leaves other errors alone', async () => {
    const r401 = toAuthErrorResponse(new AuthError(401))!;
    expect(r401.status).toBe(401);
    expect(await r401.json()).toEqual({ error: 'unauthorized' });
    const r403 = toAuthErrorResponse(new AuthError(403))!;
    expect(r403.status).toBe(403);
    expect(await r403.json()).toEqual({ error: 'forbidden' });
    expect(toAuthErrorResponse(new Error('boom'))).toBeNull();
  });
});
