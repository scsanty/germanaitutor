import { describe, it, expect, vi } from 'vitest';
import { createDbClient } from '../db/client';
import { createAttemptService } from './attemptService';
import { createTestOutService } from './testOutService';
import { addSecondMilestone, markComplete, seedTutoringCurriculum } from '@/test/tutoringFixtures';
import { testUser } from '@/test/users';

// Task 6: two users answer on one database. Anna's attempts, completions and reviews never count for Ben, and
// Ben's writes never change Anna's rows.
function twoUsers() {
  const db = createDbClient(':memory:');
  seedTutoringCurriculum(db);
  addSecondMilestone(db);
  const anna = testUser(db, { id: 'anna' });
  const ben = testUser(db, { id: 'ben' });
  let day = 24;
  const attempts = (userId: string) =>
    createAttemptService(db, {
      userId,
      gradeFreeText: vi.fn().mockResolvedValue({ ok: true, result: 'correct', feedback: { en: 'Good.', de: 'Gut.' } }),
      now: () => new Date(2026, 8, day, 10, 0),
    });
  const rows = (sql: string) => db.prepare(sql).all();
  return { db, anna, ben, attempts, rows, setDay: (d: number) => (day = d) };
}

const right = { type: 'multiple_choice', selectedIndex: 0 } as const;
const knew = { type: 'flashcard', rating: 'knew' } as const;

describe('attemptService per user', () => {
  it("completes, seeds and locks per user, and never moves another user's review", async () => {
    const { db, anna, ben, attempts, rows, setDay } = twoUsers();
    await attempts(anna).recordAttempt('a1-greet__ex1', right, 'lesson');
    const done = await attempts(anna).recordAttempt('a1-greet__ex2', knew, 'lesson');
    expect(done.justCompleted).toBe(true);

    // Anna's completion does not open a1-sein for Ben, and her passed exercises are not his.
    await expect(attempts(ben).recordAttempt('a1-sein__ex2', { type: 'fill_blank', text: 'bin' }, 'lesson')).rejects.toMatchObject({
      code: 'lesson_locked',
    });
    const first = await attempts(ben).recordAttempt('a1-greet__ex1', right, 'lesson');
    expect(first).toMatchObject({ passedExerciseIds: ['a1-greet__ex1'], lessonCompleted: false });
    // Anna's due review is not Ben's.
    setDay(26);
    await expect(attempts(ben).recordAttempt('a1-greet__ex1', right, 'queue')).rejects.toMatchObject({ code: 'not_due' });

    // Ben completes too: his own completion, review and deck card; Anna's rows stay as they were.
    setDay(24);
    expect((await attempts(ben).recordAttempt('a1-greet__ex2', knew, 'lesson')).justCompleted).toBe(true);
    expect(rows('SELECT user_id, lesson_id FROM lesson_completions ORDER BY user_id')).toEqual([
      { user_id: anna, lesson_id: 'a1-greet' },
      { user_id: ben, lesson_id: 'a1-greet' },
    ]);
    expect(rows("SELECT user_id FROM exercise_srs_state WHERE exercise_id = 'a1-greet__ex1' ORDER BY user_id")).toEqual([
      { user_id: anna },
      { user_id: ben },
    ]);
    expect(rows('SELECT user_id, lemma FROM vocabulary_items ORDER BY user_id')).toEqual([
      { user_id: anna, lemma: 'der Hund' },
      { user_id: ben, lemma: 'der Hund' },
    ]);
    // Ben's queue answer moves his review from his own state, never Anna's (she has many more repetitions).
    db.exec("UPDATE exercise_srs_state SET repetitions = 7, interval_days = 60 WHERE user_id = 'anna'");
    const annaReview = rows("SELECT * FROM exercise_srs_state WHERE user_id = 'anna'");
    setDay(30);
    await attempts(ben).recordAttempt('a1-greet__ex1', right, 'queue');
    expect(rows("SELECT * FROM exercise_srs_state WHERE user_id = 'anna'")).toEqual(annaReview);
    expect(rows("SELECT repetitions FROM exercise_srs_state WHERE user_id = 'ben'")).toEqual([{ repetitions: 2 }]);
  });

  it("marks a lesson done for the caller only", async () => {
    const { db, anna, ben, attempts, rows } = twoUsers();
    db.exec("INSERT INTO lessons (id, track, source_level, skill, title) VALUES ('a1-empty', 'generic', 'A1', 'grammar', 'Empty')");
    db.exec("INSERT INTO lesson_placements (lesson_id, milestone_id) VALUES ('a1-empty', 'g-a1-m1')");
    markComplete(db, 'a1-empty', anna);
    await attempts(ben).markLessonDone('a1-empty');
    expect(rows("SELECT user_id FROM lesson_completions WHERE lesson_id = 'a1-empty' ORDER BY user_id")).toEqual([
      { user_id: anna },
      { user_id: ben },
    ]);
  });
});

describe('testOutService per user', () => {
  function testOuts(db: ReturnType<typeof twoUsers>['db'], userId: string) {
    return createTestOutService(db, { userId, now: () => new Date('2026-09-29T10:00:00.000Z'), random: () => 0.3, aiAvailable: () => false });
  }

  it("keeps each user's test-out, its answers and its pass to that user", async () => {
    const { db, anna, ben, rows } = twoUsers();
    db.exec(`INSERT INTO lessons (id, track, source_level, skill, title) VALUES
        ('a1-late2', 'generic', 'A1', 'grammar', 'Later two'), ('a1-late3', 'generic', 'A1', 'grammar', 'Later three');
      INSERT INTO lesson_placements (lesson_id, milestone_id) VALUES ('a1-late2', 'g-a1-m2'), ('a1-late3', 'g-a1-m2');
      INSERT INTO exercises (id, lesson_id, type, content) VALUES
        ('a1-late2__ex1', 'a1-late2', 'multiple_choice', '{"question":"Q2?","options":["ja","nein"],"correctIndex":0}'),
        ('a1-late2__ex2', 'a1-late2', 'multiple_choice', '{"question":"Q3?","options":["ja","nein"],"correctIndex":0}'),
        ('a1-late3__ex1', 'a1-late3', 'multiple_choice', '{"question":"Q4?","options":["ja","nein"],"correctIndex":0}'),
        ('a1-late3__ex2', 'a1-late3', 'multiple_choice', '{"question":"Q5?","options":["ja","nein"],"correctIndex":0}')`);
    const run = testOuts(db, anna).start('g-a1-m2');
    expect(testOuts(db, ben).state('g-a1-m2').status.status).toBe('available');
    await expect(testOuts(db, ben).answer('g-a1-m2', run.questions[0].id, right)).rejects.toMatchObject({ kind: 'unavailable' });
    // Ben's start opens his own attempt beside Anna's open one.
    const benRun = testOuts(db, ben).start('g-a1-m2');
    expect(benRun.attemptId).not.toBe(run.attemptId);
    expect(benRun.answered).toBe(0);

    for (const q of run.questions) {
      const given = q.type === 'fill_blank' ? { type: 'fill_blank', text: 'bin' } : right;
      await testOuts(db, anna).answer('g-a1-m2', q.id, given as never);
    }
    expect(testOuts(db, anna).state('g-a1-m2').lastResult?.passed).toBe(true);
    expect(testOuts(db, ben).state('g-a1-m2')).toMatchObject({ status: { status: 'in_progress', answered: 0 }, lastResult: null });
    expect(rows("SELECT DISTINCT user_id FROM lesson_completions WHERE lesson_id = 'a1-late'")).toEqual([{ user_id: anna }]);

    // Ben's own pass writes his completion even though Anna already has hers (per-user conflict target).
    for (const q of benRun.questions) {
      const given = q.type === 'fill_blank' ? { type: 'fill_blank', text: 'bin' } : right;
      await testOuts(db, ben).answer('g-a1-m2', q.id, given as never);
    }
    expect(rows("SELECT user_id FROM lesson_completions WHERE lesson_id = 'a1-late' ORDER BY user_id")).toEqual([
      { user_id: anna },
      { user_id: ben },
    ]);
  });
});
