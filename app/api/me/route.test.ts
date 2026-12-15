// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { strFromU8, unzipSync } from 'fflate';

// Task 9: GET /api/me (S8: the user's roles), DELETE /api/me (self-deletion, confirmed by the typed email) and
// GET /api/me/export. Real sessions: only next/headers is replaced (test/isolation/realSession.ts).
vi.mock('next/headers', async () => (await import('@/test/isolation/realSession')).nextHeadersMock());

import { closeDb, getDb } from '@/lib/db/client';
import { getCurrentUser } from '@/lib/auth/session';
import { speechTmpDir } from '@/lib/speech/clips';
import { actAs, signUpAndSignIn, type SignedInUser } from '@/test/isolation/realSession';
import { rowsOfUser, seedEveryPerUserTable } from '@/test/seedEveryPerUserTable';
import { DELETE, GET } from './route';
import { GET as exportGet } from './export/route';

let dir: string;
let owner: SignedInUser;
let anna: SignedInUser;
beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'gait-me-'));
  process.env.GAIT_DATA_DIR = dir;
  owner = await signUpAndSignIn(getDb(), 'Olga', ['owner', 'content_admin', 'student']);
  anna = await signUpAndSignIn(getDb(), 'Anna');
});
afterEach(() => {
  actAs(null);
  closeDb();
  rmSync(dir, { recursive: true, force: true });
  delete process.env.GAIT_DATA_DIR;
});

const del = (body: unknown) =>
  DELETE(new Request('http://localhost/api/me', { method: 'DELETE', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }));

describe('GET /api/me', () => {
  it("answers the signed-in user's id, email, name and roles, and 401 when signed out", async () => {
    actAs(owner);
    const res = await GET();
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ id: owner.id, email: 'olga@example.com', name: 'Olga', roles: ['content_admin', 'owner', 'student'] });
    actAs(anna);
    expect((await (await GET()).json()).roles).toEqual(['student']);
    actAs(null);
    expect((await GET()).status).toBe(401);
  });
});

describe('DELETE /api/me', () => {
  it('refuses without the account email typed, and changes nothing', async () => {
    actAs(anna);
    const before = rowsOfUser(getDb(), anna.id, []);
    for (const body of [{}, { email: 'olga@example.com' }, { email: 'anna@example' }, null]) {
      const res = await del(body);
      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({ code: 'email_mismatch' });
    }
    expect(rowsOfUser(getDb(), anna.id, [])).toEqual(before);
    expect((await getCurrentUser())?.id).toBe(anna.id);
  });

  it('deletes every row and speech file of the signed-in user, signs them out, and ignores any other id sent', async () => {
    const a = seedEveryPerUserTable(getDb(), anna.id, 'A');
    actAs(anna);
    const res = await del({ email: '  Anna@Example.com ', userId: owner.id });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    // The session cookie is expired in the answer, and the session row is gone with the user.
    expect(res.headers.getSetCookie().some((c) => /session_token=;/.test(c) && /Max-Age=0/i.test(c))).toBe(true);
    expect(await getCurrentUser()).toBeNull();
    expect(Object.entries(rowsOfUser(getDb(), anna.id, a.freestyleSessionIds)).filter(([, n]) => n > 0)).toEqual([]);
    expect(existsSync(join(speechTmpDir(), a.clipFiles[0]))).toBe(false);
    expect(getDb().prepare('SELECT 1 FROM "user" WHERE id = ?').get(owner.id)).toBeTruthy();
  });

  it('refuses the last Owner with 409, keeping the account and the session', async () => {
    actAs(owner);
    const res = await del({ email: 'olga@example.com' });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: 'last_owner' });
    expect((await getCurrentUser())?.id).toBe(owner.id);
  });

  it('answers 401 when signed out', async () => {
    actAs(null);
    expect((await del({ email: 'anna@example.com' })).status).toBe(401);
  });
});

describe('GET /api/me/export', () => {
  it("downloads a zip of the signed-in user's own data, never cached", async () => {
    seedEveryPerUserTable(getDb(), anna.id, 'A');
    seedEveryPerUserTable(getDb(), owner.id, 'O');
    actAs(anna);
    const res = await exportGet();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/zip');
    expect(res.headers.get('content-disposition')).toMatch(/^attachment; filename="nadoch-my-data-\d{4}-\d{2}-\d{2}\.zip"$/);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
    expect(JSON.parse(strFromU8(files['user.json'])).id).toBe(anna.id);
    const all = Object.values(files).map((b) => strFromU8(b)).join('\n');
    expect(all).toContain('A-profile-display_name');
    expect(all).not.toContain(owner.id);
    expect(all).not.toMatch(/O-[a-z_]+-/);
  });

  it('answers 401 when signed out', async () => {
    actAs(null);
    expect((await exportGet()).status).toBe(401);
  });
});
