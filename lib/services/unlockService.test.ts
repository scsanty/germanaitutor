import { describe, it, expect } from 'vitest';
import { createDbClient } from '../db/client';
import { createProfileService } from './profileService';
import { createUnlockService } from './unlockService';
import { markComplete, passLevelExam, seedTutoringCurriculum } from '@/test/tutoringFixtures';
import type Database from 'better-sqlite3';
import { testUser } from '@/test/users';

function clearances(db: Database.Database) {
  return db.prepare('SELECT track, level FROM level_clearances ORDER BY track, level').all();
}

function addTelcB1(db: Database.Database) {
  db.exec(`
    INSERT INTO milestones (id, track, level, title, difficulty_rank) VALUES ('t-b1-m1', 'telc', 'B1', 'B1 basics', 1);
    INSERT INTO lessons (id, track, source_level, skill, title) VALUES ('t-b1-l1', 'telc', 'B1', 'grammar', 'Lesson');
    INSERT INTO lesson_placements (lesson_id, milestone_id) VALUES ('t-b1-l1', 't-b1-m1');
  `);
}

function setup() {
  const db = createDbClient(':memory:');
  return { profiles: createProfileService(db, { userId: testUser(db) }), unlocks: createUnlockService(db, { userId: testUser(db) }) };
}

describe('unlockService', () => {
  it('treats every level up to the highest unlocked one as unlocked', () => {
    const { profiles, unlocks } = setup();
    profiles.writeLevelState({ highestUnlockedLevel: 'A2' });
    expect(unlocks.isLevelUnlocked('A1')).toBe(true);
    expect(unlocks.isLevelUnlocked('A2')).toBe(true);
    expect(unlocks.isLevelUnlocked('B1')).toBe(false);
  });

  it('raises the unlocked level and records a notice when asked', () => {
    const { unlocks } = setup();
    const profile = unlocks.raiseUnlockedLevel('A2', { notify: true });
    expect(profile).toMatchObject({ highestUnlockedLevel: 'A2', unlockNoticeLevel: 'A2', activeLevel: 'A1' });
  });

  it('raises without a notice when notify is false', () => {
    const { unlocks } = setup();
    expect(unlocks.raiseUnlockedLevel('B1', { notify: false })).toMatchObject({
      highestUnlockedLevel: 'B1',
      unlockNoticeLevel: null,
    });
  });

  it('never lowers the unlocked level', () => {
    const { profiles, unlocks } = setup();
    profiles.writeLevelState({ highestUnlockedLevel: 'B2' });
    expect(unlocks.raiseUnlockedLevel('A2', { notify: true })).toMatchObject({
      highestUnlockedLevel: 'B2',
      unlockNoticeLevel: null,
    });
  });

  it('keeps the higher level in the notice when a second unlock happens first', () => {
    const { unlocks } = setup();
    unlocks.raiseUnlockedLevel('A2', { notify: true });
    expect(unlocks.raiseUnlockedLevel('B1', { notify: true }).unlockNoticeLevel).toBe('B1');
  });

  it('switching moves the active level to the notice level and clears it', () => {
    const { unlocks } = setup();
    unlocks.raiseUnlockedLevel('B1', { notify: true });
    expect(unlocks.resolveUnlockNotice('switch')).toMatchObject({ activeLevel: 'B1', unlockNoticeLevel: null });
  });

  it('dismissing clears the notice and keeps the active level', () => {
    const { unlocks } = setup();
    unlocks.raiseUnlockedLevel('B1', { notify: true });
    expect(unlocks.resolveUnlockNotice('dismiss')).toMatchObject({ activeLevel: 'A1', unlockNoticeLevel: null });
  });

  it('does nothing when there is no notice', () => {
    const { unlocks } = setup();
    expect(unlocks.resolveUnlockNotice('switch')).toMatchObject({ activeLevel: 'A1', unlockNoticeLevel: null });
  });

  // B1: a level clears only when its lessons are done AND its exam is passed. Here the Goethe A1 exam is
  // passed first; the lessons follow, and the unlock happens at the last one.
  it('raises the unlock with a notice once the lessons are done and the exam was passed earlier', () => {
    const db = createDbClient(':memory:');
    seedTutoringCurriculum(db);
    const unlocks = createUnlockService(db, { userId: testUser(db) });
    passLevelExam(db, testUser(db), 'goethe', 'A1');
    expect(unlocks.checkLevelFinishedAfterCompletion('A1').highestUnlockedLevel).toBe('A1');
    expect(clearances(db)).toEqual([]);
    markComplete(db, 'a1-goethe-greet');
    expect(unlocks.checkLevelFinishedAfterCompletion('A1')).toMatchObject({
      highestUnlockedLevel: 'A2',
      unlockNoticeLevel: 'A2',
    });
    expect(clearances(db)).toEqual([{ track: 'goethe', level: 'A1' }]);
  });

  it('does not unlock when the lessons are done but the exam is not passed', () => {
    const db = createDbClient(':memory:');
    seedTutoringCurriculum(db);
    markComplete(db, 'a1-goethe-greet');
    expect(createUnlockService(db, { userId: testUser(db) }).checkLevelFinishedAfterCompletion('A1')).toMatchObject({
      highestUnlockedLevel: 'A1',
      unlockNoticeLevel: null,
    });
    expect(clearances(db)).toEqual([]);
  });

  it('needs both blocks passed: the written block alone does not clear the level', () => {
    const db = createDbClient(':memory:');
    seedTutoringCurriculum(db);
    markComplete(db, 'a1-goethe-greet');
    passLevelExam(db, testUser(db), 'goethe', 'A1', ['written']);
    const unlocks = createUnlockService(db, { userId: testUser(db) });
    expect(unlocks.checkLevelFinishedAfterCompletion('A1').highestUnlockedLevel).toBe('A1');
    passLevelExam(db, testUser(db), 'goethe', 'A1', ['oral']);
    expect(unlocks.checkLevelFinishedAfterCompletion('A1').highestUnlockedLevel).toBe('A2');
  });

  it('ignores a passed exam of another level or track', () => {
    const db = createDbClient(':memory:');
    seedTutoringCurriculum(db);
    markComplete(db, 'a1-goethe-greet');
    passLevelExam(db, testUser(db), 'goethe', 'A2');
    passLevelExam(db, testUser(db), 'telc', 'A1');
    expect(createUnlockService(db, { userId: testUser(db) }).checkLevelFinishedAfterCompletion('A1').highestUnlockedLevel).toBe('A1');
  });

  // The unlock is profile-wide, so a telc clear opens the next level in every track.
  it('a clear in telc unlocks the next level in all tracks', () => {
    const db = createDbClient(':memory:');
    addTelcB1(db);
    createProfileService(db, { userId: testUser(db) }).writeLevelState({ highestUnlockedLevel: 'B1', activeLevel: 'B1' });
    markComplete(db, 't-b1-l1');
    passLevelExam(db, testUser(db), 'telc', 'B1');
    const unlocks = createUnlockService(db, { userId: testUser(db) });
    expect(unlocks.checkLevelFinishedAfterCompletion('B1')).toMatchObject({ highestUnlockedLevel: 'B2', unlockNoticeLevel: 'B2' });
    expect(clearances(db)).toEqual([{ track: 'telc', level: 'B1' }]);
    expect(unlocks.isLevelUnlocked('B2')).toBe(true);
  });

  // Spec: existing profiles keep their unlocks; nothing is re-locked and no clearance is invented.
  it('a profile already at B2 stays at B2 with no exam passes', () => {
    const db = createDbClient(':memory:');
    seedTutoringCurriculum(db);
    createProfileService(db, { userId: testUser(db) }).writeLevelState({ highestUnlockedLevel: 'B2', activeLevel: 'A1' });
    markComplete(db, 'a1-greet');
    markComplete(db, 'a1-sein');
    const unlocks = createUnlockService(db, { userId: testUser(db) });
    for (const level of ['A1', 'A2', 'B1', 'B2'] as const) {
      expect(unlocks.checkLevelFinishedAfterCompletion(level)).toMatchObject({ highestUnlockedLevel: 'B2', unlockNoticeLevel: null });
    }
    expect(clearances(db)).toEqual([]);
  });

  // A clearance, once recorded, keeps counting even if an admin edit later adds an unfinished lesson.
  it('raises the unlock from an earlier clearance', () => {
    const db = createDbClient(':memory:');
    db.prepare("INSERT INTO level_clearances (user_id, track, level, cleared_at) VALUES (?, 'telc', 'A1', '2026-09-01T00:00:00.000Z')").run(testUser(db));
    expect(createUnlockService(db, { userId: testUser(db) }).checkLevelFinishedAfterCompletion('A1').highestUnlockedLevel).toBe('A2');
  });

  it('does nothing after finishing C1, since there is no level above it', () => {
    const db = createDbClient(':memory:');
    const profiles = createProfileService(db, { userId: testUser(db) });
    profiles.writeLevelState({ highestUnlockedLevel: 'C1' });
    expect(createUnlockService(db, { userId: testUser(db) }).checkLevelFinishedAfterCompletion('C1').highestUnlockedLevel).toBe('C1');
  });
});
