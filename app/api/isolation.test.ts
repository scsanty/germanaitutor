// @vitest-environment node
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

// Task 8 (preflight §6, B3): Ben can never read, change, count or delete Anna's data through any route. Both sign in
// for real (only next/headers is replaced; see test/isolation/realSession.ts) and every call goes to the real handler.
// The AI adapter is faked below aiService, so each user's own key is still chosen for real; the speech sidecar is faked.
vi.mock('next/headers', async () => (await import('@/test/isolation/realSession')).nextHeadersMock());
vi.mock('@/lib/providers/registry', async () => (await import('@/test/isolation/fakeAi')).registryMock());
vi.mock('@/lib/speech/speechProvider', async (orig) => (await import('@/test/isolation/fakeSpeech')).speechMock(await orig<object>()));

import { closeDb, getDb } from '@/lib/db/client';
import { deleteUser } from '@/lib/services/accountService';
import { PER_USER_TABLES } from '@/lib/db/userScope';
import { getProfileForRequest } from '@/lib/auth/requestProfile';
import { getAuth } from '@/lib/auth/auth';
import { sharedSpeechAvailability } from '@/lib/speech/speechAvailability';
import { callRoute, exportedMethods, loadRoute, routeFiles } from '@/test/isolation/callRoute';
import type { UserCase } from '@/test/isolation/caseTypes';
import { keysUsed, prompts, resetFakeAi } from '@/test/isolation/fakeAi';
import { MARKERS } from '@/test/isolation/markers';
import { actAs } from '@/test/isolation/realSession';
import { classify, ROUTE_TABLE } from '@/test/isolation/routeTable';
import { normalize, rowCounts, snapshotOf } from '@/test/isolation/snapshot';
import { buildWorld, type World } from '@/test/isolation/world';

const FILES = routeFiles();
const USER_CASES: [string, UserCase][] = Object.entries(ROUTE_TABLE)
  .flatMap(([file, c]) => (c.kind === 'user' ? c.cases.map((u) => [file, u] as [string, UserCase]) : []))
  .sort(([, a], [, b]) => (a.phase ?? 1) - (b.phase ?? 1));
const name = (file: string, c: UserCase) => `${c.method} ${file.replace(/^app\/api\/|\/route\.ts$/g, '')}${c.label ? ` (${c.label})` : ''}`;

let world: World;
let prev: string | undefined;

beforeAll(async () => {
  prev = process.env.GAIT_DATA_DIR;
  process.env.GAIT_DATA_DIR = mkdtempSync(join(tmpdir(), 'gait-isolation-'));
  resetFakeAi();
  world = await buildWorld();
}, 60_000);

afterAll(async () => {
  await new Promise((r) => setTimeout(r, 50));
  closeDb();
  sharedSpeechAvailability().clear();
  resetFakeAi();
  if (prev === undefined) delete process.env.GAIT_DATA_DIR;
  else process.env.GAIT_DATA_DIR = prev;
});

describe('the route table', () => {
  it('classifies every route file found on disk, and names no file that is gone', () => {
    expect(FILES.length).toBeGreaterThan(100);
    expect(FILES.filter((f) => !classify(f)), 'unclassified route files').toEqual([]);
    expect(Object.keys(ROUTE_TABLE).filter((f) => !FILES.includes(f)), 'stale table entries').toEqual([]);
  });

  it('has a case for every handler of every per-user route, and no case for a handler that does not exist', async () => {
    const problems: string[] = [];
    for (const [file, c] of Object.entries(ROUTE_TABLE)) {
      if (c.kind !== 'user') continue;
      const methods = exportedMethods(await loadRoute(file));
      for (const m of methods) if (!c.cases.some((u) => u.method === m)) problems.push(`no case for ${m} ${file}`);
      for (const u of c.cases) if (!methods.includes(u.method)) problems.push(`no handler for ${u.method} ${file}`);
    }
    expect(problems).toEqual([]);
    expect(new Set(USER_CASES.map(([f]) => f)).size).toBeGreaterThanOrEqual(60);
  });
});

describe('per-user isolation', () => {
  it("Anna has rows in every per-user table, and sees her own markers (the positive control)", async () => {
    expect(Object.entries(rowCounts(snapshotOf(world.ids.userId))).filter(([, n]) => n === 0)).toEqual([]);
    actAs(world.anna);
    const problems: string[] = [];
    for (const [file, c] of USER_CASES) {
      if (c.kind !== 'read' || !c.aSees) continue;
      const res = await callRoute(file, c.method, c.call(world.ids));
      if (res.status !== 200) problems.push(`${name(file, c)}: Anna got ${res.status}`);
      for (const m of c.aSees) if (!res.text.includes(MARKERS[m])) problems.push(`${name(file, c)}: Anna doesn't see ${m}`);
    }
    expect(problems).toEqual([]);
  });

  it('S6: the layout and i18n read the signed-in user\'s own profile', async () => {
    actAs(world.anna);
    expect(await getProfileForRequest()).toEqual({ uiLanguage: 'de', theme: 'light', soundEnabled: false });
    actAs(world.ben);
    expect(await getProfileForRequest()).toEqual({ uiLanguage: 'en', theme: 'dark', soundEnabled: true });
  });

  it("Better Auth lists only Ben's own sessions to Ben", async () => {
    const sessions = await getAuth().api.listSessions({ headers: new Headers({ cookie: world.ben.cookie }) });
    expect(sessions.length).toBeGreaterThan(0);
    expect(sessions.map((s) => s.userId)).toEqual(sessions.map(() => world.ben.id));
  });

  it('B8: on this fresh database every per-user table has user_id NOT NULL', () => {
    for (const table of PER_USER_TABLES) {
      const col = (getDb().prepare(`PRAGMA table_info(${table})`).all() as { name: string; notnull: number }[]).find((c) => c.name === 'user_id');
      expect(col?.notnull, table).toBe(1);
    }
  });

  it("Ben's call to every per-user route shows none of Anna's data and changes none of it", async () => {
    const before = snapshotOf(world.ids.userId);
    keysUsed.length = 0;
    prompts.length = 0;
    const problems: string[] = [];
    for (const [file, c] of USER_CASES) {
      actAs(world.ben);
      c.before?.();
      const res = await callRoute(file, c.method, c.call(world.ids));
      c.after?.(res.json);
      const label = name(file, c);
      if (c.kind === 'own' && c.bCheck) {
        const problem = c.bCheck(res.json, world.ids);
        if (problem) problems.push(`${label}: ${problem}`);
      }
      for (const m of world.markers) if (res.text.includes(m)) problems.push(`${label}: Ben sees ${m}`);
      if (c.kind === 'read' && res.status !== 200) problems.push(`${label}: read answered ${res.status}`);
      if (c.kind === 'own' && !c.status.includes(res.status)) problems.push(`${label}: answered ${res.status}, expected ${c.status.join('/')}: ${res.text.slice(0, 160)}`);
      if (c.kind === 'foreign') {
        const want = c.status ?? 404;
        if (res.status !== want) problems.push(`${label}: Anna's id answered ${res.status}, expected ${want}: ${res.text.slice(0, 160)}`);
        const never = await callRoute(file, c.method, c.unknown(world.ids));
        const code = (r: { json: unknown }) => (r.json as { code?: string } | null)?.code ?? null;
        if (never.status !== res.status || code(never) !== code(res)) {
          problems.push(`${label}: Anna's id (${res.status} ${code(res)}) differs from an unknown id (${never.status} ${code(never)})`);
        }
      }
      const after = snapshotOf(world.ids.userId);
      for (const table of Object.keys(before)) {
        if (JSON.stringify(after[table]) !== JSON.stringify(before[table])) problems.push(`${label}: changed Anna's ${table}`);
      }
    }
    expect(problems).toEqual([]);
    // Ben's AI calls ran on his own key, never on Anna's, and no prompt sent with his key held any of her data (I2).
    expect(keysUsed).toContain('sk-B-key');
    expect(keysUsed).not.toContain(MARKERS.apiKey);
    const bens = prompts.filter((p) => p.key === 'sk-B-key');
    expect(bens.length).toBeGreaterThanOrEqual(5);
    expect(bens.flatMap((p) => world.markers.filter((m) => p.text.includes(m))), "Anna's markers in Ben's prompts").toEqual([]);
  }, 60_000);

  it("Anna's own calls with the same ids still work: Ben's 404s were about ownership", async () => {
    actAs(world.anna);
    const problems: string[] = [];
    for (const [file, c] of USER_CASES) {
      if (c.kind !== 'foreign' || c.aStatus === 'skip') continue;
      c.before?.();
      const res = await callRoute(file, c.method, c.call(world.ids));
      if (res.status !== c.aStatus) problems.push(`${name(file, c)}: Anna got ${res.status}, expected ${c.aStatus}: ${res.text.slice(0, 160)}`);
      if (c.aText && !res.text.includes(c.aText)) problems.push(`${name(file, c)}: Anna's answer lacks "${c.aText}": ${res.text.slice(0, 160)}`);
    }
    expect(problems).toEqual([]);
  }, 30_000);
});

describe('counts, lists and the routes outside the per-user table', () => {
  // Before the differential below deletes Anna (review m1).
  it('shared-content routes answer Ben without any of Anna\'s markers', async () => {
    actAs(world.ben);
    for (const [file, c] of Object.entries(ROUTE_TABLE)) {
      if (c.kind !== 'shared' || !c.sample) continue;
      const res = await callRoute(file, c.sample.method, c.sample.call);
      expect(res.status, file).toBe(200);
      for (const m of world.markers) expect(res.text, `${file} shows ${m}`).not.toContain(m);
    }
  });

  it("every read of Ben's answers exactly the same once Anna and all her rows are deleted: no count, list or state of his depends on hers", async () => {
    const reads = USER_CASES.filter(([, c]) => c.kind === 'read' && !c.noDiff);
    const record = async () => {
      actAs(world.ben);
      const out: Record<string, string> = {};
      for (const [file, c] of reads) {
        const res = await callRoute(file, c.method, c.call(world.ids));
        out[name(file, c)] = `${res.status} ${normalize(res.text)}`;
      }
      return out;
    };
    const withAnna = await record();
    deleteUser(getDb(), world.ids.userId);
    expect(Object.values(rowCounts(snapshotOf(world.ids.userId))).filter((n) => n > 0), 'rows of Anna left').toEqual([]);
    const withoutAnna = await record();
    expect(reads.length).toBeGreaterThan(20);
    for (const key of Object.keys(withAnna)) expect(withoutAnna[key], key).toBe(withAnna[key]);
  });

  it('every admin route answers 403 to Ben (a student) on every handler, with his real session', async () => {
    actAs(world.ben);
    const admin = FILES.filter((f) => classify(f)?.kind === 'admin');
    expect(admin.length).toBeGreaterThan(30);
    for (const file of admin) {
      for (const method of exportedMethods(await loadRoute(file))) {
        const params = { id: '1', otherId: '2', hash: 'a'.repeat(64), track: 'generic', level: 'A1' };
        const body = method === 'GET' || method === 'DELETE' ? undefined : {};
        expect((await callRoute(file, method, { params, body })).status, `${method} ${file}`).toBe(403);
      }
    }
  });
});
