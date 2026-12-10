import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeAudio } from '../audio/audioStore';
import { createDbClient } from '../db/client';
import { ensureUnsortedExists } from '../curriculum-admin/unsortedBucket';
import { createProfileService } from './profileService';
import { createProgressService } from './progressService';
import { createUnlockService } from './unlockService';
import { addAttempt, addListeningExercise, addSecondMilestone, listeningHash, markComplete, passLevelExam, scheduleReview, seedTutoringCurriculum } from '@/test/tutoringFixtures';
import { testUser } from '@/test/users';

function setup() {
  const db = createDbClient(':memory:');
  seedTutoringCurriculum(db);
  return { db, progress: createProgressService(db, { userId: testUser(db) }), profiles: createProfileService(db, { userId: testUser(db) }) };
}

function lessonsOf(tree: ReturnType<ReturnType<typeof createProgressService>['getTree']>) {
  return tree.milestones.flatMap((m) => m.lessons);
}

describe('progressService bilingual views', () => {
  it('resolves the tree and locked views to the UI language, and gives the open lesson both languages', async () => {
    const { db, progress, profiles } = setup();
    db.exec(`UPDATE lessons SET title_de = 'Begrüßen', explanation = 'Say Hallo.', explanation_de = 'Sag Hallo.' WHERE id = 'a1-greet';
      UPDATE milestones SET title_de = 'Grundlagen' WHERE id = 'g-a1-m1';`);
    profiles.updateProfile({ uiLanguage: 'de' });
    const tree = progress.getTree();
    expect(tree.milestones[0].title).toBe('Grundlagen');
    expect(tree.milestones[0].lessons.find((l) => l.id === 'a1-greet')?.title).toBe('Begrüßen');
    const view = await progress.getLessonView('a1-greet');
    expect(view).toMatchObject({
      locked: false,
      title: { en: 'Saying hello', de: 'Begrüßen' },
      explanation: { en: 'Say Hallo.', de: 'Sag Hallo.' },
    });
  });
});

describe('progressService.getTree', () => {
  it('lists the active track+level in tree order and hides the Unsorted bucket', async () => {
    const { db, progress } = setup();
    const { milestoneId } = ensureUnsortedExists(db, 'generic', 'A1');
    db.exec(`
      INSERT INTO lessons (id, track, source_level, skill, title) VALUES ('a1-hidden', 'generic', 'A1', 'grammar', 'Hidden');
      INSERT INTO lesson_placements (lesson_id, milestone_id) VALUES ('a1-hidden', '${milestoneId}');
    `);

    const tree = progress.getTree();
    expect(tree).toMatchObject({ track: 'generic', level: 'A1' });
    expect(tree.milestones.map((m) => m.title)).toEqual(['Basics']);
    expect(lessonsOf(tree).map((l) => l.id)).toEqual(['a1-greet', 'a1-sein']);
  });

  it('shows not started, in progress, and complete', async () => {
    const { db, progress } = setup();
    expect(lessonsOf(progress.getTree()).map((l) => l.status)).toEqual(['not_started', 'not_started']);
    addAttempt(db, 'a1-sein__ex2', 'wrong');
    markComplete(db, 'a1-greet');
    expect(lessonsOf(progress.getTree()).map((l) => l.status)).toEqual(['complete', 'in_progress']);
  });

  it('shows a lesson completed through a concept link as covered via that track', async () => {
    const { db, progress, profiles } = setup();
    markComplete(db, 'a1-greet');
    profiles.updateProfile({ activeTrack: 'goethe' });
    expect(lessonsOf(progress.getTree())).toEqual([
      expect.objectContaining({ id: 'a1-goethe-greet', status: 'covered', coveredVia: 'generic' }),
    ]);
  });

  it('locks a lesson until its prerequisites are done, counting shared completion, and lays out branches', async () => {
    const { db, progress } = setup();
    const lesson = (id: string) => progress.getTree().milestones.flatMap((m) => m.lessons).find((l) => l.id === id)!;
    expect(lesson('a1-greet')).toMatchObject({ locked: false, branch: 0, column: 0, row: 0 });
    expect(lesson('a1-sein')).toMatchObject({ locked: true, branch: 0, column: 0, row: 1 });
    expect(progress.getTree().milestones[0].edges).toEqual([{ from: 'a1-greet', to: 'a1-sein' }]);
    markComplete(db, 'a1-goethe-greet');
    expect(lesson('a1-sein').locked).toBe(false);
  });

  it('ranks milestones, gates the next rank, shows earlier prerequisites as chips, and reports the test-out', async () => {
    const { db, progress } = setup();
    addSecondMilestone(db);
    db.exec("INSERT INTO lesson_prerequisites (lesson_id, prerequisite_lesson_id) VALUES ('a1-late', 'a1-greet')");
    const tree = progress.getTree();
    expect(tree.milestones.map((m) => [m.id, m.rank, m.state])).toEqual([
      ['g-a1-m1', 1, 'open'],
      ['g-a1-m2', 2, 'locked'],
    ]);
    expect(tree.milestones[1].lessons[0]).toMatchObject({
      id: 'a1-late',
      locked: true,
      earlierPrerequisites: [{ id: 'a1-greet', title: 'Saying hello', done: false }],
    });
    // a1-late has only two eligible exercises, so the draw would be too small.
    expect(tree.milestones[1].testOut).toEqual({ status: 'too_few_questions' });
    expect(tree.milestones[0].testOut).toEqual({ status: 'none' });
  });
});

describe('progressService.getTree exam node', () => {
  it('shows the exam node locked until the milestones are complete, then open, then passed', () => {
    const { db, progress } = setup();
    expect(progress.getTree().exam).toEqual({ status: 'locked' });
    markComplete(db, 'a1-greet');
    markComplete(db, 'a1-sein');
    expect(progress.getTree().exam).toMatchObject({ status: 'open' });
    passLevelExam(db, 'generic', 'A1', undefined, undefined, testUser(db));
    expect(progress.getTree().exam).toMatchObject({ status: 'passed' });
  });

  // Spec: NaDoch cross-track rule. The NaDoch exam opens once the level is cleared in any track, while its
  // own milestones stay gated.
  it('opens the NaDoch node after a telc B1 clearance while NaDoch B1 milestones are locked', () => {
    const { db, progress, profiles } = setup();
    db.exec(`
      INSERT INTO milestones (id, track, level, title, difficulty_rank) VALUES
        ('g-b1-m1', 'generic', 'B1', 'B1 one', 1), ('g-b1-m2', 'generic', 'B1', 'B1 two', 2),
        ('t-b1-m1', 'telc', 'B1', 'telc B1', 1);
      INSERT INTO lessons (id, track, source_level, skill, title) VALUES
        ('g-b1-l1', 'generic', 'B1', 'grammar', 'G one'), ('g-b1-l2', 'generic', 'B1', 'grammar', 'G two'),
        ('t-b1-l1', 'telc', 'B1', 'grammar', 'T one');
      INSERT INTO lesson_placements (lesson_id, milestone_id) VALUES
        ('g-b1-l1', 'g-b1-m1'), ('g-b1-l2', 'g-b1-m2'), ('t-b1-l1', 't-b1-m1');
    `);
    profiles.writeLevelState({ highestUnlockedLevel: 'B1', activeLevel: 'B1' });
    expect(progress.getTree().exam).toEqual({ status: 'locked' });

    markComplete(db, 't-b1-l1');
    passLevelExam(db, 'telc', 'B1', undefined, undefined, testUser(db));
    createUnlockService(db, { userId: testUser(db) }).checkLevelFinishedAfterCompletion('B1');

    const tree = progress.getTree();
    expect(tree.milestones.map((m) => m.state)).toEqual(['open', 'locked']);
    expect(tree.exam).toMatchObject({ status: 'open' });
  });
});

describe('progressService.isLevelFinished', () => {
  it('needs every visible lesson done, own or shared, and ignores Unsorted', async () => {
    const { db, progress } = setup();
    const { milestoneId } = ensureUnsortedExists(db, 'generic', 'A1');
    db.exec(`
      INSERT INTO lessons (id, track, source_level, skill, title) VALUES ('a1-hidden', 'generic', 'A1', 'grammar', 'Hidden');
      INSERT INTO lesson_placements (lesson_id, milestone_id) VALUES ('a1-hidden', '${milestoneId}');
    `);
    expect(progress.isLevelFinished('generic', 'A1')).toBe(false);
    markComplete(db, 'a1-goethe-greet');
    expect(progress.isLevelFinished('generic', 'A1')).toBe(false);
    markComplete(db, 'a1-sein');
    expect(progress.isLevelFinished('generic', 'A1')).toBe(true);
  });

  it('never counts a level without visible lessons as finished', async () => {
    const { progress } = setup();
    expect(progress.isLevelFinished('telc', 'A1')).toBe(false);
  });
});

describe('progressService.getLessonView', () => {
  it('returns null for an unknown lesson', async () => {
    expect(await setup().progress.getLessonView('nope')).toBeNull();
  });

  it('shows a lesson above the unlocked range as locked', async () => {
    expect(await setup().progress.getLessonView('a2-past')).toEqual({
      locked: 'level',
      id: 'a2-past',
      title: 'The past of sein',
      level: 'A2',
      unlocksAfter: 'A1',
    });
  });

  it('does not list a prerequisite that sits in Unsorted', async () => {
    const { db, progress } = setup();
    const { milestoneId } = ensureUnsortedExists(db, 'generic', 'A1');
    db.prepare('UPDATE lesson_placements SET milestone_id = ? WHERE lesson_id = ?').run(milestoneId, 'a1-greet');
    expect(await progress.getLessonView('a1-sein')).toMatchObject({ locked: false, prerequisites: [] });
  });

  it('returns content, exercises in authored order without answers, progress, and prerequisites', async () => {
    const { db, progress } = setup();
    markComplete(db, 'a1-greet');
    addAttempt(db, 'a1-sein__ex10', 'wrong');
    addAttempt(db, 'a1-sein__ex10', 'almost');
    const view = await progress.getLessonView('a1-sein');
    expect(view).toEqual({
      locked: false,
      id: 'a1-sein',
      title: { en: 'The verb sein', de: '' },
      track: 'generic',
      level: 'A1',
      skill: 'grammar',
      explanation: { en: 'ich bin, du bist', de: '' },
      examples: null,
      exercises: [
        { id: 'a1-sein__ex2', type: 'fill_blank', textWithBlank: 'Ich ___ müde.' },
        { id: 'a1-sein__ex10', type: 'free_text', prompt: 'Say that you are tired.' },
      ],
      unavailableAudio: 0,
      passedExerciseIds: ['a1-sein__ex10'],
      completed: false,
      prerequisites: [{ id: 'a1-greet', title: 'Saying hello', done: true }],
    });
  });

  it('reports a completed lesson', async () => {
    const { db, progress } = setup();
    markComplete(db, 'a1-greet');
    expect(await progress.getLessonView('a1-greet')).toMatchObject({ locked: false, completed: true });
    expect(progress.isCompleted('a1-greet')).toBe(true);
    expect(progress.isCompleted('a1-sein')).toBe(false);
  });
});

describe('progressService.getDailyQueue', () => {
  const today = '2026-09-24';

  it('lists due exercises of the active track+level, most overdue first, including Unsorted', async () => {
    const { db, progress } = setup();
    const { milestoneId } = ensureUnsortedExists(db, 'generic', 'A1');
    db.exec(`UPDATE lesson_placements SET milestone_id = '${milestoneId}' WHERE lesson_id = 'a1-sein'`);
    scheduleReview(db, 'a1-greet__ex1', '2026-09-24');
    scheduleReview(db, 'a1-sein__ex2', '2026-09-20');
    scheduleReview(db, 'a1-sein__ex10', '2026-09-25');
    scheduleReview(db, 'a1-goethe-greet__ex1', '2026-09-01');

    const queue = await progress.getDailyQueue(today);
    expect(queue).toMatchObject({ track: 'generic', level: 'A1', cap: 50, answeredToday: 0 });
    expect(queue.items).toEqual([
      {
        lessonId: 'a1-sein',
        lessonTitle: 'The verb sein',
        exercise: { id: 'a1-sein__ex2', type: 'fill_blank', textWithBlank: 'Ich ___ müde.' },
      },
      {
        lessonId: 'a1-greet',
        lessonTitle: 'Saying hello',
        exercise: { id: 'a1-greet__ex1', type: 'multiple_choice', question: 'How do you greet someone?', options: ['Hallo', 'Tschüss'] },
      },
    ]);
  });

  it('counts queue answers today against the cap and drops what was already answered', async () => {
    const { db, progress, profiles } = setup();
    profiles.updateProfile({ dailyReviewCap: 2 });
    scheduleReview(db, 'a1-greet__ex1', '2026-09-20');
    scheduleReview(db, 'a1-sein__ex10', '2026-09-21');
    scheduleReview(db, 'a1-sein__ex2', '2026-09-22');
    addAttempt(db, 'a1-greet__ex1', 'correct', { source: 'queue', on: today });
    addAttempt(db, 'a1-sein__ex2', 'correct', { source: 'lesson', on: today });

    const queue = await progress.getDailyQueue(today);
    expect(queue.answeredToday).toBe(1);
    expect(queue.items.map((i) => i.exercise.id)).toEqual(['a1-sein__ex10']);
  });

  // B1: a vocabulary-lesson flashcard lives in the deck; a flashcard in any other lesson stays here.
  it('never puts vocabulary-lesson flashcards in the Daily Queue', async () => {
    const { db, progress } = setup();
    db.exec(`INSERT INTO exercises (id, lesson_id, type, content) VALUES ('a1-sein__card', 'a1-sein', 'flashcard', '{"front":"ich bin","back":"I am"}')`);
    scheduleReview(db, 'a1-greet__ex2', '2026-09-20');
    scheduleReview(db, 'a1-greet__ex1', '2026-09-20');
    scheduleReview(db, 'a1-sein__card', '2026-09-20');
    expect((await progress.getDailyQueue('2026-09-29')).items.map((i) => i.exercise.id)).toEqual(['a1-greet__ex1', 'a1-sein__card']);
  });

  // Writing: a letter task is never in the Daily Queue, even if a review row exists for it.
  it('never puts letter tasks in the Daily Queue', async () => {
    const { db, progress } = setup();
    db.exec(`INSERT INTO exercises (id, lesson_id, type, content) VALUES ('a1-sein__letter', 'a1-sein', 'letter', '{"tasks":[]}')`);
    scheduleReview(db, 'a1-sein__letter', '2026-09-20');
    scheduleReview(db, 'a1-greet__ex1', '2026-09-20');
    expect((await progress.getDailyQueue('2026-09-29')).items.map((i) => i.exercise.id)).toEqual(['a1-greet__ex1']);
  });

  // Speaking: a spoken response is never in the Daily Queue, even if a review row exists for it.
  it('never puts spoken responses in the Daily Queue', async () => {
    const { db, progress } = setup();
    db.exec(`INSERT INTO exercises (id, lesson_id, type, content) VALUES ('a1-sein__spoken', 'a1-sein', 'spoken_response', '{"prompt":"Wie geht es?","modelAnswer":"Gut."}')`);
    scheduleReview(db, 'a1-sein__spoken', '2026-09-20');
    scheduleReview(db, 'a1-greet__ex1', '2026-09-20');
    expect((await progress.getDailyQueue('2026-09-29')).items.map((i) => i.exercise.id)).toEqual(['a1-greet__ex1']);
  });

  it('suggests the first incomplete lesson whose prerequisites are done', async () => {
    const { db, progress } = setup();
    expect((await progress.getDailyQueue(today)).suggestedLesson).toEqual({ id: 'a1-greet', title: 'Saying hello' });
    markComplete(db, 'a1-greet');
    expect((await progress.getDailyQueue(today)).suggestedLesson).toEqual({ id: 'a1-sein', title: 'The verb sein' });
    markComplete(db, 'a1-sein');
    expect((await progress.getDailyQueue(today)).suggestedLesson).toBeNull();
  });
});

describe('progressService.getLessonView locks', () => {
  it('returns a lesson-locked view naming the reason, and the open view once unlocked', async () => {
    const { db, progress } = setup();
    addSecondMilestone(db);
    expect(await progress.getLessonView('a1-late')).toEqual({
      locked: 'lesson',
      id: 'a1-late',
      title: 'A later lesson',
      level: 'A1',
      reason: 'milestone',
      milestone: { id: 'g-a1-m1', title: 'Basics' },
      missingPrerequisites: [],
    });
    markComplete(db, 'a1-greet');
    markComplete(db, 'a1-sein');
    expect(await progress.getLessonView('a1-late')).toMatchObject({ locked: false, id: 'a1-late' });
  });

  it('suggests the first open lesson that is not done', async () => {
    const { db, progress } = setup();
    addSecondMilestone(db);
    markComplete(db, 'a1-greet');
    expect((await progress.getDailyQueue('2026-09-29')).suggestedLesson).toEqual({ id: 'a1-sein', title: 'The verb sein' });
  });
});

// Spec: availability rules. The speech service is injected (S7); the cache is real, in a temp data dir.
describe('progressService listening availability', () => {
  let dataDir: string;
  beforeEach(() => {
    dataDir = mkdtempSync(join(tmpdir(), 'gait-progress-audio-'));
    process.env.GAIT_DATA_DIR = dataDir;
  });
  afterEach(() => {
    rmSync(dataDir, { recursive: true, force: true });
    delete process.env.GAIT_DATA_DIR;
  });

  function listeningSetup(speechUp: () => Promise<boolean>) {
    const db = createDbClient(':memory:');
    seedTutoringCurriculum(db);
    addListeningExercise(db, 'a1-greet__ex3', 'a1-greet');
    return { db, progress: createProgressService(db, { userId: testUser(db), audio: { speechUp } }) };
  }

  it('drops a listening exercise without a cached file while the speech service is down', async () => {
    const { progress } = listeningSetup(async () => false);
    const view = await progress.getLessonView('a1-greet');
    expect(view).toMatchObject({ locked: false, unavailableAudio: 1 });
    expect(view && !view.locked && view.exercises.map((e) => e.id)).toEqual(['a1-greet__ex1', 'a1-greet__ex2']);
  });

  it('keeps it when the file is cached, without asking the speech service', async () => {
    writeAudio(await listeningHash(), Buffer.from('ogg'));
    const speechUp = vi.fn(async () => false);
    const { progress } = listeningSetup(speechUp);
    const view = await progress.getLessonView('a1-greet');
    expect(view).toMatchObject({ locked: false, unavailableAudio: 0 });
    const listening = view && !view.locked ? view.exercises.find((e) => e.id === 'a1-greet__ex3') : undefined;
    expect(listening).toMatchObject({ type: 'audio_questions', audio: { hash: await listeningHash(), available: true } });
    expect(JSON.stringify(listening)).not.toContain('Nein, mit dem Bus'); // no transcript or evidence before answering
    expect(speechUp).not.toHaveBeenCalled();
  });

  it('keeps it while the speech service is up (rendered on demand)', async () => {
    const { progress } = listeningSetup(async () => true);
    const view = await progress.getLessonView('a1-greet');
    expect(view).toMatchObject({ locked: false, unavailableAudio: 0 });
    expect(view && !view.locked && view.exercises.find((e) => e.id === 'a1-greet__ex3')).toMatchObject({ audio: { available: true } });
  });

  it('skips a due listening review in the queue while it cannot be heard; it stays due (S9)', async () => {
    const { db, progress } = listeningSetup(async () => false);
    scheduleReview(db, 'a1-greet__ex1', '2026-09-20');
    scheduleReview(db, 'a1-greet__ex3', '2026-09-19');
    expect((await progress.getDailyQueue('2026-09-24')).items.map((i) => i.exercise.id)).toEqual(['a1-greet__ex1']);
    writeAudio(await listeningHash(), Buffer.from('ogg'));
    expect((await progress.getDailyQueue('2026-09-24')).items.map((i) => i.exercise.id)).toEqual(['a1-greet__ex3', 'a1-greet__ex1']);
  });
});
