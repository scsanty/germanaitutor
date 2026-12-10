// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { chmodSync, copyFileSync, existsSync, mkdtempSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { closeDb, getDb, getDbPath } from '@/lib/db/client';

let cookieHeader = '';
vi.mock('next/headers', () => ({ headers: async () => new Headers(cookieHeader ? { cookie: cookieHeader } : {}) }));

import { getAuth } from './auth';
import { setupOwner } from './setup';
import { getCurrentUser } from './session';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gait-authlife-'));
  process.env.GAIT_DATA_DIR = dir;
  cookieHeader = '';
});
afterEach(() => {
  closeDb();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

const PASSWORD = 'a long password';
async function signIn(email: string): Promise<Response> {
  const res = await getAuth().api.signInEmail({ body: { email, password: PASSWORD }, asResponse: true });
  if (res.ok) cookieHeader = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  return res;
}
function removeDbFiles(): void {
  const path = getDbPath();
  for (const p of [path, `${path}-wal`, `${path}-shm`]) if (existsSync(p)) unlinkSync(p);
}

describe('Better Auth follows the app database through a reset or an import (review I-1)', () => {
  it('after a reset, the old session no longer validates and a new Owner can set up and sign in', async () => {
    await setupOwner({ email: 'old@example.com', password: PASSWORD, name: 'Old' });
    await signIn('old@example.com');
    expect(await getCurrentUser()).toMatchObject({ email: 'old@example.com' });
    // What /api/reset does.
    closeDb();
    removeDbFiles();
    getDb();
    expect(await getCurrentUser()).toBeNull();
    await setupOwner({ email: 'new@example.com', password: PASSWORD, name: 'New' });
    expect((await signIn('new@example.com')).status).toBe(200);
    expect(await getCurrentUser()).toMatchObject({ email: 'new@example.com', roles: ['content_admin', 'owner', 'student'] });
  });

  it('after an import replaces the file, auth reads the restored users and forgets the old sessions', async () => {
    const backupDir = mkdtempSync(join(tmpdir(), 'gait-authlife-backup-'));
    try {
      process.env.GAIT_DATA_DIR = backupDir;
      await setupOwner({ email: 'restored@example.com', password: PASSWORD, name: 'Restored' });
      closeDb(); // checkpoints the WAL into app.db
      const backup = join(backupDir, 'app.db');

      process.env.GAIT_DATA_DIR = dir;
      await setupOwner({ email: 'current@example.com', password: PASSWORD, name: 'Current' });
      await signIn('current@example.com');
      expect(await getCurrentUser()).toMatchObject({ email: 'current@example.com' });
      // What /api/backup/import does: close, then overwrite the database file.
      closeDb();
      removeDbFiles();
      copyFileSync(backup, getDbPath());
      getDb();
      expect(await getCurrentUser()).toBeNull();
      expect((await signIn('restored@example.com')).status).toBe(200);
      expect(await getCurrentUser()).toMatchObject({ email: 'restored@example.com' });
    } finally {
      rmSync(backupDir, { recursive: true, force: true });
    }
  });
});

describe('production configuration (review M-2, M-3)', () => {
  const SECRET = 'x'.repeat(32);
  beforeEach(() => vi.stubEnv('NODE_ENV', 'production'));

  it('refuses a missing or non-https APP_URL', () => {
    vi.stubEnv('BETTER_AUTH_SECRET', SECRET);
    vi.stubEnv('APP_URL', '');
    expect(() => getAuth()).toThrow(/APP_URL/);
    vi.stubEnv('APP_URL', 'http://nadoch.example.ts.net');
    expect(() => getAuth()).toThrow(/APP_URL/);
  });

  it('refuses a secret shorter than 32 characters', () => {
    vi.stubEnv('APP_URL', 'https://nadoch.example.ts.net');
    vi.stubEnv('BETTER_AUTH_SECRET', 'changeme');
    expect(() => getAuth()).toThrow(/at least 32/);
  });

  it('starts with an https APP_URL and a long secret, and issues Secure cookies', async () => {
    vi.stubEnv('APP_URL', 'https://nadoch.example.ts.net');
    vi.stubEnv('BETTER_AUTH_SECRET', SECRET);
    await setupOwner({ email: 'o@example.com', password: PASSWORD, name: 'O' });
    const res = await getAuth().api.signInEmail({ body: { email: 'o@example.com', password: PASSWORD }, asResponse: true });
    expect(res.status).toBe(200);
    const cookie = res.headers.getSetCookie().find((c) => c.includes('session_token='))!;
    expect(cookie).toMatch(/^__Secure-better-auth\.session_token=/);
    expect(cookie).toMatch(/; Secure/i);
  });
});

describe('development auth.key (review M-3)', () => {
  it('tightens a readable key file to 0600 and refuses one that is too short', () => {
    vi.stubEnv('BETTER_AUTH_SECRET', '');
    const key = join(dir, 'auth.key');
    writeFileSync(key, 'a'.repeat(64));
    chmodSync(key, 0o644);
    getAuth();
    expect(statSync(key).mode & 0o777).toBe(0o600);
    closeDb();
    writeFileSync(key, 'short');
    expect(() => getAuth()).toThrow(/too short/);
  });
});

describe('session refresh reaches the cookie (review M-4)', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const expiresAt = () => Date.parse((getDb().prepare('SELECT expiresAt FROM session').get() as { expiresAt: string }).expiresAt);

  it('server rendering never refreshes; the browser get-session call extends the session and resends the cookie', async () => {
    await setupOwner({ email: 'o@example.com', password: PASSWORD, name: 'O' });
    await signIn('o@example.com');
    // A session signed in more than a day ago (7-day expiry, refreshed after 1 day).
    const aged = new Date(Date.now() + 6 * DAY - 60_000).toISOString();
    getDb().prepare('UPDATE session SET expiresAt = ?').run(aged);

    expect(await getCurrentUser()).not.toBeNull();
    expect(expiresAt()).toBe(Date.parse(aged));

    const res = await getAuth().handler(new Request('http://localhost:3000/api/auth/get-session', { headers: { cookie: cookieHeader } }));
    expect(res.status).toBe(200);
    expect(res.headers.getSetCookie().some((c) => c.startsWith('better-auth.session_token=') && /Max-Age=604800/.test(c))).toBe(true);
    expect(expiresAt()).toBeGreaterThan(Date.now() + 7 * DAY - 60_000);
  });
});
