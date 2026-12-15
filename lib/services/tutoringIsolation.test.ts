import { describe, it, expect } from 'vitest';
import { createDbClient } from '../db/client';
import { lessonLock, loadDoneState, loadLevelGating } from './levelGating';
import { testOutStatusFor } from './testOutStatus';
import { createProgressService } from './progressService';
import { createDashboardService } from './dashboardService';
import { addAttempt, addSecondMilestone, markComplete, scheduleReview, seedTutoringCurriculum } from '@/test/tutoringFixtures';
import { testUser } from '@/test/users';

// Task 6: two users on one database. Anna's rows must never be read, changed or counted for Ben.
function twoUsers() {
  const db = createDbClient(':memory:');
  seedTutoringCurriculum(db);
  addSecondMilestone(db);
  const anna = testUser(db, { id: 'anna' });
  const ben = testUser(db, { id: 'ben' });
  return { db, anna, ben };
}

const at = { now: new Date('2026-09-29T10:00:00.000Z'), aiAvailable: false };

describe('levelGating per user', () => {
  it("never counts another user's completions", () => {
    const { db, anna, ben } = twoUsers();
    markComplete(db, 'a1-greet', anna);
    markComplete(db, 'a1-sein', anna);
    expect([...loadDoneState(db, anna).completed].sort()).toEqual(['a1-greet', 'a1-sein']);
    expect(loadDoneState(db, ben)).toEqual({ completed: new Set(), coveredVia: new Map() });
    expect(loadLevelGating(db, anna, 'generic', 'A1').states.get('g-a1-m2')).toBe('open');
    expect(loadLevelGating(db, ben, 'generic', 'A1').states.get('g-a1-m2')).toBe('locked');
    expect(lessonLock(db, anna, 'a1-late').locked).toBe(false);
    expect(lessonLock(db, ben, 'a1-late').locked).toBe(true);
    expect(lessonLock(db, ben, 'a1-sein').locked).toBe(true);
  });
});

describe('testOutStatus per user', () => {
  it("ignores another user's open test-out and failed cooldown", () => {
    const { db, anna, ben } = twoUsers();
    const open = db.prepare(
      "INSERT INTO milestone_testouts (user_id, milestone_id, status, exercise_ids, answers, started_at, finished_at) VALUES (?, 'g-a1-m2', ?, '[\"a1-late__ex1\"]', '[]', ?, ?)"
    );
    open.run(anna, 'in_progress', '2026-09-29T09:00:00.000Z', null);
    const benGating = loadLevelGating(db, ben, 'generic', 'A1');
    expect(testOutStatusFor(db, anna, loadLevelGating(db, anna, 'generic', 'A1'), 'g-a1-m2', at).status).toBe('in_progress');
    expect(testOutStatusFor(db, ben, benGating, 'g-a1-m2', at).status).toBe('too_few_questions');
    db.prepare("UPDATE milestone_testouts SET status = 'failed', finished_at = '2026-09-29T09:30:00.000Z'").run();
    expect(testOutStatusFor(db, anna, loadLevelGating(db, anna, 'generic', 'A1'), 'g-a1-m2', at).status).toBe('cooldown');
    expect(testOutStatusFor(db, ben, benGating, 'g-a1-m2', at).status).toBe('too_few_questions');
  });
});

describe('progressService per user', () => {
  it("builds the tree, lesson view and queue from the user's own rows only", async () => {
    const { db, anna, ben } = twoUsers();
    addAttempt(db, 'a1-greet__ex1', 'correct', { userId: anna, on: '2026-09-29', source: 'queue' });
    markComplete(db, 'a1-greet', anna);
    scheduleReview(db, 'a1-greet__ex1', '2026-09-28', anna);
    scheduleReview(db, 'a1-sein__ex2', '2026-09-28', anna);
    const forAnna = createProgressService(db, { userId: anna });
    const forBen = createProgressService(db, { userId: ben });

    expect(forAnna.isCompleted('a1-greet')).toBe(true);
    expect(forBen.isCompleted('a1-greet')).toBe(false);
    expect(forAnna.passedExerciseIds('a1-greet')).toEqual(['a1-greet__ex1']);
    expect(forBen.passedExerciseIds('a1-greet')).toEqual([]);
    expect(forBen.isLevelFinished('generic', 'A1')).toBe(false);

    const benLessons = forBen.getTree().milestones.flatMap((m) => m.lessons);
    expect(benLessons.find((l) => l.id === 'a1-greet')?.status).toBe('not_started');
    expect(benLessons.find((l) => l.id === 'a1-sein')?.locked).toBe(true);
    expect(await forBen.getLessonView('a1-sein')).toMatchObject({ locked: 'lesson' });
    expect(await forBen.getLessonView('a1-greet')).toMatchObject({ completed: false, passedExerciseIds: [] });

    const annaQueue = await forAnna.getDailyQueue('2026-09-29');
    expect(annaQueue.answeredToday).toBe(1);
    expect(annaQueue.items.map((i) => i.exercise.id)).toEqual(['a1-sein__ex2']);
    const benQueue = await forBen.getDailyQueue('2026-09-29');
    expect(benQueue).toMatchObject({ answeredToday: 0, items: [] });
    expect(benQueue.suggestedLesson?.id).toBe('a1-greet');
  });
});

describe('dashboardService per user', () => {
  it("shows neither another user's lesson to continue nor their activity", async () => {
    const { db, anna, ben } = twoUsers();
    addAttempt(db, 'a1-greet__ex1', 'wrong', { userId: anna, on: '2026-09-27' });
    const dashboard = (userId: string) => createDashboardService(db, { userId, now: () => new Date(2026, 8, 29, 10, 0) }).getDashboard();
    const annas = await dashboard(anna);
    expect(annas.activity.reduce((n, d) => n + d.count, 0)).toBe(1);
    const bens = await dashboard(ben);
    expect(bens.activity.reduce((n, d) => n + d.count, 0)).toBe(0);
    markComplete(db, 'a1-greet', anna);
    expect((await dashboard(ben)).skills.find((s) => s.skill === 'vocabulary')).toEqual({ skill: 'vocabulary', done: 0, total: 1 });
  });
});
