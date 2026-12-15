import type Database from 'better-sqlite3';
import type { CefrLevel, Track } from '../types';
import { isNeverReviewedType, NEVER_REVIEWED_SQL, type Exercise } from '../curriculum/types';
import { meetsCompletionRule } from '../tutoring/completion';
import { localDate } from '../tutoring/dates';
import type { FreeTextGradingInput } from '../tutoring/freeTextGrading';
import type { GradeResult } from '../tutoring/grading';
import {
  answerTextFor,
  correctAnswerFor,
  revealFor,
  type AttemptOutcome,
  type AttemptSource,
  type LessonAnswer,
  type SpokenOutcome,
} from '../tutoring/lessonAnswers';
import { computeNextReview, seedReview, type SrsState } from '../tutoring/srs';
import { errorBodyFor, type ApiErrorBody, type ErrorCode, type ErrorParams } from '../tutoring/errorCodes';
import { findItemByKey, lessonCardKey, lessonCardLemma, vocabularyCardContent } from '../deck/lessonCards';
import { createCurriculumService } from './curriculumService';
import { createDeckService } from './deckService';
import { gradeExerciseAnswer, type GradableSpeechClip } from './exerciseGrading';
import { createSpeechClipService } from './speechClipService';
import { lessonLock } from './levelGating';
import { gradeFreeText, type FreeTextGradeOutcome } from './freeTextGradingService';
import { recordMistakes } from './errorLogService';
import { gradeLessonLetter, type LessonLetterInput, type LetterGradeOutcome } from './letterGradingService';
import type { FreeTextMistake } from '../tutoring/freeTextGrading';
import type { LetterGrade } from '../writing/letterGrading';
import { storeFeedback, type LocalizedText } from '../i18n/localizedText';
import { createProfileService } from './profileService';
import { createProgressService } from './progressService';
import { createUnlockService } from './unlockService';
import type { AudioAvailabilityDeps } from '../audio/audioAvailability';

export type AttemptErrorKind = 'not_found' | 'locked' | 'bad_request' | 'grading_failed';

const DEFAULT_CODE: Record<AttemptErrorKind, ErrorCode> = {
  not_found: 'not_found',
  locked: 'level_locked',
  bad_request: 'bad_request',
  grading_failed: 'ai_failed',
};

export class AttemptError extends Error {
  readonly code: ErrorCode;
  constructor(
    message: string,
    readonly kind: AttemptErrorKind,
    code?: ErrorCode,
    readonly params?: ErrorParams
  ) {
    super(message);
    this.code = code ?? DEFAULT_CODE[kind];
  }
}

const STATUS_FOR: Record<AttemptErrorKind, number> = { not_found: 404, locked: 403, bad_request: 400, grading_failed: 502 };

export function toAttemptErrorResponse(err: unknown): { status: number; body: ApiErrorBody } | null {
  if (!(err instanceof AttemptError)) return null;
  return { status: STATUS_FOR[err.kind], body: errorBodyFor(err) };
}

export interface AttemptDeps {
  // Task 5: the signed-in user; their profile, AI key and (Task 6) attempts, completions and reviews.
  userId: string;
  gradeFreeText?: (input: FreeTextGradingInput) => Promise<FreeTextGradeOutcome>;
  // S6: tests inject the lesson letter grader instead of mocking the AI module.
  gradeLetter?: (input: LessonLetterInput) => Promise<LetterGradeOutcome>;
  now?: () => Date;
  // Listening availability (S7): tests inject fakes for the speech service and the audio cache.
  audio?: AudioAvailabilityDeps;
  // Speaking: where a clip answer's transcript comes from (defaults to the speech_clips table).
  getSpeechClip?: (clipId: string) => GradableSpeechClip | null;
}

interface ExerciseRow {
  id: string;
  lesson_id: string;
  track: Exercise['track'];
  type: Exercise['type'];
  content: string;
}

interface SrsRow {
  repetitions: number;
  ease_factor: number;
  interval_days: number;
  next_due_at: string;
}

// S5: a letter's summary stays readable as {en, de} for the lesson chat (readFeedback); the whole
// grade rides along under `letter`.
function storedFeedback(feedback: LocalizedText | null, letter: LetterGrade | undefined): string | null {
  if (letter) return JSON.stringify({ en: letter.summary.en, de: letter.summary.de, letter });
  return feedback ? storeFeedback(feedback) : null;
}

export function createAttemptService(db: Database.Database, deps: AttemptDeps) {
  const { userId } = deps;
  const now = deps.now ?? (() => new Date());
  const gradeFree = deps.gradeFreeText ?? ((input: FreeTextGradingInput) => gradeFreeText(db, deps.userId, input));
  const gradeLetter = deps.gradeLetter ?? ((input: LessonLetterInput) => gradeLessonLetter(db, input, { userId: deps.userId }));
  const curriculum = createCurriculumService(db);
  const profiles = createProfileService(db, { userId: deps.userId });
  const progress = createProgressService(db, { userId: deps.userId, audio: deps.audio });
  const unlocks = createUnlockService(db, { userId: deps.userId });
  const deck = createDeckService(db, { userId: deps.userId, now });
  const getSpeechClip = deps.getSpeechClip ?? ((clipId: string) => createSpeechClipService(db, { userId: deps.userId }).getClip(clipId));

  function getExercise(exerciseId: string): Exercise {
    const row = db.prepare('SELECT * FROM exercises WHERE id = ?').get(exerciseId) as ExerciseRow | undefined;
    if (!row) throw new AttemptError(`Exercise not found: ${exerciseId}`, 'not_found');
    return { id: row.id, lessonId: row.lesson_id, track: row.track, type: row.type, content: JSON.parse(row.content) };
  }

  // Spec: Level Unlocking — the API rejects answers in a locked level.
  function getUnlockedLesson(lessonId: string) {
    const lesson = curriculum.getLesson(lessonId, 'generic'); // getLesson ignores its track argument
    if (!lesson) throw new AttemptError(`Lesson not found: ${lessonId}`, 'not_found');
    if (!unlocks.isLevelUnlocked(lesson.sourceLevel)) {
      throw new AttemptError(`Level ${lesson.sourceLevel} is locked`, 'locked', 'level_locked', { level: lesson.sourceLevel });
    }
    return lesson;
  }

  // Phase 2 leftover: a queue answer must be a real, due review of the active track+level that
  // hasn't been answered in the queue today — otherwise it would count against the daily cap.
  function assertDueInQueue(exerciseId: string, today: string): void {
    const { activeTrack, activeLevel } = profiles.getProfile();
    const due = db
      .prepare(
        `SELECT 1
         FROM exercises e
         JOIN exercise_srs_state st ON st.exercise_id = e.id AND st.user_id = ?
         JOIN lessons l ON l.id = e.lesson_id
         JOIN lesson_placements p ON p.lesson_id = e.lesson_id
         JOIN milestones m ON m.id = p.milestone_id
         WHERE e.id = ? AND m.track = ? AND m.level = ? AND st.next_due_at <= ?
           AND NOT (e.type = 'flashcard' AND l.skill = 'vocabulary')
           AND e.type NOT IN ${NEVER_REVIEWED_SQL}
           AND NOT EXISTS (
             SELECT 1 FROM lesson_attempts a WHERE a.user_id = st.user_id AND a.exercise_id = e.id AND a.source = 'queue' AND a.answered_on = ?
           )`
      )
      .get(userId, exerciseId, activeTrack, activeLevel, today, today);
    if (!due) throw new AttemptError('This review is not due', 'bad_request', 'not_due');
  }

  async function grade(
    exercise: Exercise,
    answer: LessonAnswer,
    lesson: { sourceLevel: CefrLevel; track: Track }
  ): Promise<{
    result: GradeResult;
    feedback: LocalizedText | null;
    itemResults?: boolean[];
    mistakes?: FreeTextMistake[];
    letter?: LetterGrade;
    spoken?: SpokenOutcome;
  }> {
    const graded = await gradeExerciseAnswer(exercise, answer, lesson.sourceLevel, {
      gradeFreeText: gradeFree,
      gradeLetter: (input) => gradeLetter({ ...input, track: lesson.track }),
      getSpeechClip,
    });
    if (graded.ok) return graded;
    if (graded.reason === 'bad_request') throw new AttemptError(graded.message, 'bad_request');
    throw new AttemptError(graded.message, 'grading_failed', graded.code, graded.params);
  }

  function getSrs(exerciseId: string): SrsState | null {
    const row = db
      .prepare('SELECT repetitions, ease_factor, interval_days, next_due_at FROM exercise_srs_state WHERE user_id = ? AND exercise_id = ?')
      .get(userId, exerciseId) as SrsRow | undefined;
    if (!row) return null;
    return {
      repetitions: row.repetitions,
      easeFactor: row.ease_factor,
      intervalDays: row.interval_days,
      nextDueAt: row.next_due_at,
    };
  }

  // Task 6: the user's own review, keyed (user_id, exercise_id).
  function writeSrs(exerciseId: string, state: SrsState, at: string): void {
    db.prepare(
      `INSERT INTO exercise_srs_state (user_id, exercise_id, repetitions, ease_factor, interval_days, next_due_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, exercise_id) DO UPDATE SET repetitions = excluded.repetitions, ease_factor = excluded.ease_factor,
         interval_days = excluded.interval_days, next_due_at = excluded.next_due_at, updated_at = excluded.updated_at`
    ).run(userId, exerciseId, state.repetitions, state.easeFactor, state.intervalDays, state.nextDueAt, at);
  }

  // Spec: Spaced Repetition, "Entering review" — based on the exercise's first-ever attempt.
  // Freestyle spec (B1): a vocabulary-lesson flashcard enters the deck instead of the Daily Queue.
  // Spec: Lessons — a letter task or a spoken response never enters review, so it's never seeded
  // (at completion or after).
  function seedFromFirstAttempt(exerciseId: string, today: string, at: string): void {
    const type = db.prepare('SELECT type FROM exercises WHERE id = ?').get(exerciseId) as { type: string } | undefined;
    if (type && isNeverReviewedType(type.type)) return;
    const first = db
      .prepare('SELECT result FROM lesson_attempts WHERE user_id = ? AND exercise_id = ? ORDER BY id LIMIT 1')
      .get(userId, exerciseId) as { result: GradeResult } | undefined;
    if (!first) return;
    const state = seedReview(first.result, today);
    const card = vocabularyCardContent(db, exerciseId);
    if (card) deck.addFromLesson({ front: card.front, meaningEn: card.back, exerciseId, state });
    else writeSrs(exerciseId, state, at);
  }

  // S7: a vocabulary flashcard of a completed lesson enters the deck once (when it was added after
  // completion). Later lesson answers count for the lesson only and never move the deck's due date.
  function inDeck(front: string): boolean {
    return findItemByKey(db, userId, lessonCardKey(lessonCardLemma(front).lemma))?.status === 'learning';
  }

  // Stored once and never revoked. The lesson's exercises enter review at this moment, and the
  // level may now be finished.
  function completeLesson(lessonId: string, level: CefrLevel, exerciseIds: string[], today: string, at: string): void {
    db.prepare('INSERT INTO lesson_completions (user_id, lesson_id, completed_at) VALUES (?, ?, ?) ON CONFLICT(user_id, lesson_id) DO NOTHING').run(
      userId,
      lessonId,
      at
    );
    for (const exerciseId of exerciseIds) seedFromFirstAttempt(exerciseId, today, at);
    unlocks.checkLevelFinishedAfterCompletion(level);
  }

  // Spec: Server Enforcement. Lesson work on a locked lesson is refused; reviews are not affected.
  function assertLessonOpen(lessonId: string): void {
    if (lessonLock(db, userId, lessonId).locked) throw new AttemptError('This lesson is still locked', 'locked', 'lesson_locked');
  }

  async function recordAttempt(exerciseId: string, answer: LessonAnswer, source: AttemptSource): Promise<AttemptOutcome> {
    const exercise = getExercise(exerciseId);
    const lesson = getUnlockedLesson(exercise.lessonId);
    if (source === 'lesson') assertLessonOpen(lesson.id);
    if (source === 'queue') assertDueInQueue(exercise.id, localDate(now()));
    const { result, feedback, itemResults, mistakes, letter, spoken } = await grade(exercise, answer, lesson);
    // S7: free-text mistakes go to the error log after a successful grade, outside the transaction;
    // logging never breaks grading. (Letter marks were logged by the letter grader.)
    // S14: a recorded spoken answer logs as speaking; its typed fallback is free text and logs as lesson.
    recordMistakes(db, userId, spoken ? 'speaking' : 'lesson', mistakes ?? [], { now });
    // S8: availability is async (the speech service), so it's settled before the sync transaction.
    // Spec: completion counts only the exercises available at this moment.
    const exerciseIds = (await progress.availableExercises(lesson)).available.map((e) => e.id);
    const reveal = revealFor(exercise);
    const answeredAt = now();
    const at = answeredAt.toISOString();
    const today = localDate(answeredAt);

    return db.transaction((): AttemptOutcome => {
      // Spec: only the first answer to an exercise on a given day moves its schedule.
      const firstToday = !db
        .prepare('SELECT 1 FROM lesson_attempts WHERE user_id = ? AND exercise_id = ? AND answered_on = ?')
        .get(userId, exercise.id, today);
      db.prepare(
        `INSERT INTO lesson_attempts (user_id, exercise_id, lesson_id, source, result, answer_text, ai_feedback, answered_at, answered_on)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(userId, exercise.id, lesson.id, source, result, answerTextFor(exercise, answer), storedFeedback(feedback, letter), at, today);

      const wasComplete = progress.isCompleted(lesson.id);
      let justCompleted = false;
      if (wasComplete) {
        const card = vocabularyCardContent(db, exercise.id);
        const state = card ? null : getSrs(exercise.id);
        if (card) {
          if (!inDeck(card.front)) seedFromFirstAttempt(exercise.id, today, at); // added after the lesson was completed
        } else if (!state) seedFromFirstAttempt(exercise.id, today, at); // added after the lesson was completed
        else if (firstToday) writeSrs(exercise.id, computeNextReview(state, result, today), at);
      } else {
        if (meetsCompletionRule(exerciseIds, new Set(progress.passedExerciseIds(lesson.id)))) {
          completeLesson(lesson.id, lesson.sourceLevel, exerciseIds, today, at);
          justCompleted = true;
        }
      }

      return {
        result,
        correctAnswer: correctAnswerFor(exercise),
        feedback,
        passedExerciseIds: progress.passedExerciseIds(lesson.id),
        lessonCompleted: wasComplete || justCompleted,
        justCompleted,
        ...(itemResults ? { itemResults } : {}),
        ...(reveal ? { reveal } : {}),
        ...(letter ? { letter } : {}),
        ...(spoken ? { spoken } : {}),
      };
    })();
  }

  // Spec: Completion — a lesson with no exercises completes when the student taps "Mark as done".
  // I-1: a lesson whose remaining exercises are all passed (an admin deleted the rest) can also
  // complete this way, since `recordAttempt` will never see another answer to trigger it.
  // Listening: the rule counts the available exercises only; a lesson whose exercises are all
  // unavailable right now can't be marked done (nothing was shown to answer).
  async function markLessonDone(lessonId: string): Promise<{ completed: true }> {
    const lesson = getUnlockedLesson(lessonId);
    assertLessonOpen(lesson.id);
    const { all, available } = await progress.availableExercises(lesson);
    const exerciseIds = available.map((e) => e.id);
    if (all.length > 0 && !meetsCompletionRule(exerciseIds, new Set(progress.passedExerciseIds(lesson.id)))) {
      throw new AttemptError('This lesson has exercises; answer them to complete it', 'bad_request');
    }
    const doneAt = now();
    const at = doneAt.toISOString();
    db.transaction(() => {
      if (!progress.isCompleted(lesson.id)) {
        completeLesson(lesson.id, lesson.sourceLevel, exerciseIds, localDate(doneAt), at);
      }
    })();
    return { completed: true };
  }

  return { recordAttempt, markLessonDone };
}

export type AttemptService = ReturnType<typeof createAttemptService>;
