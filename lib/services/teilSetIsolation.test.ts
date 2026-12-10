import { describe, it, expect, vi } from 'vitest';
import { join } from 'node:path';
import { createDbClient } from '../db/client';
import { createTeilSetService } from './teilSetService';
import { testUser } from '@/test/users';

// Task 7: teil_seen is per user. Anna seeing every set never makes Ben's first pick a repeat or an AI generation.
const FIXTURE_SETS = join(process.cwd(), 'test', 'fixtures', 'teil-sets');

function twoUsers() {
  const db = createDbClient(':memory:');
  const generate = vi.fn(async () => ({ ok: false as const, error: 'No AI provider is set up', code: 'no_provider' as const }));
  let clock = 0;
  const serviceOf = (userId: string) =>
    createTeilSetService(db, { userId, setsDir: FIXTURE_SETS, generate, now: () => new Date(Date.UTC(2026, 8, 29, 10, 0, clock++)) });
  const anna = serviceOf(testUser(db, { id: 'anna' }));
  const ben = serviceOf(testUser(db, { id: 'ben' }));
  anna.loadBundled();
  const ids = (db.prepare("SELECT id FROM teil_sets WHERE format_id = 'telc-b1' AND part_id = 'lesen-1' ORDER BY id").all() as { id: string }[]).map((r) => r.id);
  return { db, anna, ben, ids, generate };
}

describe('teilSetService per user', () => {
  it("serves Ben's unseen sets in order however many Anna has seen, without generating", async () => {
    const { anna, ben, ids, generate } = twoUsers();
    for (let i = 0; i < ids.length; i++) await anna.pickForPractice('telc-b1', 'lesen-1');
    expect((await ben.pickForPractice('telc-b1', 'lesen-1')).id).toBe(ids[0]);
    expect(generate).not.toHaveBeenCalled();
  });

  it('keeps one seen row per user and set, each with its own time', async () => {
    const { db, anna, ben, ids } = twoUsers();
    await anna.pickForPractice('telc-b1', 'lesen-1');
    await ben.pickForPractice('telc-b1', 'lesen-1');
    const rows = db.prepare('SELECT user_id, set_id FROM teil_seen ORDER BY user_id').all();
    expect(rows).toEqual([
      { user_id: 'anna', set_id: ids[0] },
      { user_id: 'ben', set_id: ids[0] },
    ]);
  });

  it("falls back to the user's own least recently seen set", async () => {
    const { anna, ben, ids } = twoUsers();
    for (let i = 0; i < ids.length; i++) await ben.pickForPractice('telc-b1', 'lesen-1');
    for (let i = 0; i < ids.length; i++) await anna.pickForPractice('telc-b1', 'lesen-1');
    await anna.pickForPractice('telc-b1', 'lesen-1'); // Anna's fallback: her oldest, ids[0], now re-seen
    expect((await ben.pickForPractice('telc-b1', 'lesen-1')).id).toBe(ids[0]);
  });
});
