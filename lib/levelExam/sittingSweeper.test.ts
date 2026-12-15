// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { createDbClient } from '../db/client';
import { testUser } from '@/test/users';
import { closeDueSittings, retryGrading } from './sittingSweeper';
import { rebuildTable } from '../db/userScopeMigration';

// B12 / Review Focus 5: the worker sweep hands each sitting to a service built for that sitting's own user.
function setup() {
  const db = createDbClient(':memory:');
  const anna = testUser(db, { id: 'anna' });
  const ben = testUser(db, { id: 'ben' });
  db.prepare("INSERT INTO exams (id, format_id, kind, review_status, created_at) VALUES ('telc-b1__x1', 'telc-b1', 'reserved', 'approved', 'now')").run();
  const insert = db.prepare(
    "INSERT INTO exam_sittings (user_id, exam_id, format_id, block, status, started_at, deadline_at, parts, next_grading_at) VALUES (?, 'telc-b1__x1', 'telc-b1', ?, ?, 'past', ?, '[]', ?)"
  );
  const calls: string[] = [];
  const serviceFor = vi.fn((userId: string) => ({
    closeDueSitting: (id: number) => (calls.push(`close ${id} as ${userId}`), true),
    gradeSitting: async (id: number) => void calls.push(`grade ${id} as ${userId}`),
  }));
  const now = () => new Date('2026-09-30T10:00:00.000Z');
  return { db, anna, ben, insert, calls, serviceFor, now };
}

describe('sittingSweeper', () => {
  it("closes each due sitting with its own user's service, and skips one without a user", () => {
    const { db, anna, ben, insert, calls, serviceFor, now } = setup();
    const a = insert.run(anna, 'written', 'in_progress', '2026-09-30T09:00:00.000Z', null).lastInsertRowid;
    const b = insert.run(ben, 'oral', 'preparing', '2026-09-30T09:59:00.000Z', null).lastInsertRowid;
    insert.run(ben, 'written', 'in_progress', '2026-09-30T11:00:00.000Z', null); // not due yet
    // An upgraded database keeps a nullable user_id until setup and the NOT NULL step (B8); a fresh one refuses NULL.
    expect(() => insert.run(null, 'written', 'in_progress', '2026-09-30T09:00:00.000Z', null)).toThrow(/NOT NULL/);
    const sql = (db.prepare("SELECT sql FROM sqlite_master WHERE name = 'exam_sittings'").get() as { sql: string }).sql;
    db.pragma('foreign_keys = OFF');
    rebuildTable(db, 'exam_sittings', sql.replace('user_id TEXT NOT NULL', 'user_id TEXT'));
    db.pragma('foreign_keys = ON');
    insert.run(null, 'written', 'in_progress', '2026-09-30T09:00:00.000Z', null); // no user: no key may grade it
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(closeDueSittings(db, { now, serviceFor })).toBe(2);
    expect(calls).toEqual([`close ${a} as anna`, `close ${b} as ben`]);
    expect(warn).toHaveBeenCalledWith('Skipped 1 exam sitting(s) without a user');
    warn.mockRestore();
  });

  it("retries each due grading sitting with its own user's service", async () => {
    const { db, anna, ben, insert, calls, serviceFor, now } = setup();
    const a = insert.run(anna, 'written', 'grading', 'past', null).lastInsertRowid;
    const b = insert.run(ben, 'written', 'grading', 'past', '2026-09-30T09:30:00.000Z').lastInsertRowid;
    insert.run(anna, 'oral', 'grading', 'past', '2026-09-30T10:30:00.000Z'); // its retry is not due
    await retryGrading(db, { now, serviceFor });
    expect(calls).toEqual([`grade ${a} as anna`, `grade ${b} as ben`]);
    expect(serviceFor.mock.calls.map(([u]) => u)).toEqual(['anna', 'ben']);
  });
});
