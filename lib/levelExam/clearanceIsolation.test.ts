import { describe, it, expect } from 'vitest';
import { createDbClient } from '../db/client';
import { examPassed, isClearedInAnyTrack, recordClearance } from './clearance';
import { loadExamNode } from './examNode';
import { createUnlockService } from '../services/unlockService';
import { createProfileService } from '../services/profileService';
import { testUser } from '@/test/users';

// Task 7: level_clearances and passed sittings are per user. Anna's clearance must never unlock anything for Ben.
function twoUsers() {
  const db = createDbClient(':memory:');
  db.prepare("INSERT INTO exams (id, format_id, kind, review_status, created_at) VALUES ('telc-b1__x1', 'telc-b1', 'reserved', 'approved', 'now')").run();
  return { db, anna: testUser(db, { id: 'anna' }), ben: testUser(db, { id: 'ben' }) };
}

const passBoth = (db: ReturnType<typeof createDbClient>, userId: string) => {
  const insert = db.prepare(
    "INSERT INTO exam_sittings (user_id, exam_id, format_id, block, status, started_at, finished_at, parts) VALUES (?, 'telc-b1__x1', 'telc-b1', ?, 'passed', 'past', 'past', '[]')",
  );
  insert.run(userId, 'written');
  insert.run(userId, 'oral');
};

describe('level clearance per user', () => {
  it("never counts another user's passed sittings", () => {
    const { db, anna, ben } = twoUsers();
    passBoth(db, anna);
    expect(examPassed(db, anna, 'telc', 'B1')).toBe(true);
    expect(examPassed(db, ben, 'telc', 'B1')).toBe(false);
  });

  it("records and reads the user's own clearance only", () => {
    const { db, anna, ben } = twoUsers();
    recordClearance(db, anna, 'telc', 'B1', new Date('2026-09-01T00:00:00Z'));
    expect(isClearedInAnyTrack(db, anna, 'B1')).toBe(true);
    expect(isClearedInAnyTrack(db, ben, 'B1')).toBe(false);
    recordClearance(db, ben, 'telc', 'B1', new Date('2026-10-01T00:00:00Z'));
    const rows = db.prepare('SELECT user_id, cleared_at FROM level_clearances ORDER BY user_id').all();
    expect(rows).toEqual([
      { user_id: 'anna', cleared_at: '2026-09-01T00:00:00.000Z' },
      { user_id: 'ben', cleared_at: '2026-10-01T00:00:00.000Z' },
    ]);
  });

  it("does not open Ben's NaDoch exam node through Anna's clearance in another track", () => {
    const { db, anna, ben } = twoUsers();
    recordClearance(db, anna, 'telc', 'B1', new Date());
    expect(loadExamNode(db, anna, 'generic', 'B1', new Date()).status).toBe('open');
    expect(loadExamNode(db, ben, 'generic', 'B1', new Date()).status).toBe('locked');
  });

  it("does not unlock the next level for Ben when Anna cleared it", () => {
    const { db, anna, ben } = twoUsers();
    recordClearance(db, anna, 'telc', 'A1', new Date());
    createUnlockService(db, { userId: anna }).checkLevelFinishedAfterCompletion('A1');
    createUnlockService(db, { userId: ben }).checkLevelFinishedAfterCompletion('A1');
    expect(createProfileService(db, { userId: anna }).getProfile().highestUnlockedLevel).toBe('A2');
    expect(createProfileService(db, { userId: ben }).getProfile().highestUnlockedLevel).toBe('A1');
  });
});
