// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { existsSync, mkdtempSync, rmSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let cookieHeader = '';
vi.mock('next/headers', () => ({ headers: async () => new Headers(cookieHeader ? { cookie: cookieHeader } : {}) }));

// Next bundles lib/db/client.ts and lib/auth/auth.ts once for route handlers and again for server-rendered pages
// (review I-1, round 2). vi.resetModules() between dynamic imports gives two such copies of the module graph.
async function loadCopy() {
  vi.resetModules();
  const client = await import('@/lib/db/client');
  const auth = await import('@/lib/auth/auth');
  const setup = await import('@/lib/auth/setup');
  const session = await import('@/lib/auth/session');
  return { client, auth, setup, session };
}

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gait-copies-'));
  process.env.GAIT_DATA_DIR = dir;
  cookieHeader = '';
});
afterEach(async () => {
  (await import('@/lib/db/client')).closeDb();
  rmSync(dir, { recursive: true, force: true });
});

describe('two bundle copies share one database handle and one Better Auth instance', () => {
  it('a closeDb() through one copy is seen by the other', async () => {
    const pages = await loadCopy();
    const routes = await loadCopy();
    expect(routes.client).not.toBe(pages.client);

    const db = pages.client.getDb();
    expect(routes.client.getDb()).toBe(db);
    const auth = pages.auth.getAuth();
    expect(routes.auth.getAuth()).toBe(auth);

    routes.client.closeDb();
    expect(db.open).toBe(false);
    const reopened = pages.client.getDb();
    expect(reopened).not.toBe(db);
    expect(routes.client.getDb()).toBe(reopened);
    expect(pages.auth.getAuth()).not.toBe(auth);
    expect(routes.auth.getAuth()).toBe(pages.auth.getAuth());
  });

  it('after a reset through the route copy, the page copy forgets the old session and offers setup', async () => {
    const pages = await loadCopy();
    const routes = await loadCopy();
    await routes.setup.setupOwner({ email: 'old@example.com', password: 'a long password', name: 'Old' });
    const res = await routes.auth.getAuth().api.signInEmail({ body: { email: 'old@example.com', password: 'a long password' }, asResponse: true });
    cookieHeader = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    expect(await pages.session.getCurrentUser()).toMatchObject({ email: 'old@example.com' });
    expect(pages.setup.isSetupDone()).toBe(true);

    // What /api/reset does, in the route copy.
    routes.client.closeDb();
    const path = routes.client.getDbPath();
    for (const p of [path, `${path}-wal`, `${path}-shm`]) if (existsSync(p)) unlinkSync(p);
    routes.client.getDb();

    expect(await pages.session.getCurrentUser()).toBeNull();
    expect(pages.setup.isSetupDone()).toBe(false);
  });
});
