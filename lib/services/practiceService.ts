import type Database from 'better-sqlite3';
import type { Exercise, ExerciseContent, ExerciseType } from '../curriculum/types';
import { randomSuffix } from '../curriculum-admin/randomId';
import { errorBodyFor, type ApiErrorBody, type ErrorCode, type ErrorParams } from '../tutoring/errorCodes';
import { toExerciseView } from '../tutoring/exerciseView';
import type { FreeTextGradingInput } from '../tutoring/freeTextGrading';
import { correctAnswerFor, revealFor, type LessonAnswer } from '../tutoring/lessonAnswers';
import { resolveAudioGate, type AudioAvailabilityDeps } from '../audio/audioAvailability';
import { isSpeechUp } from '../speech/speechAvailability';
import { createAudioService } from './audioService';
import { buildPracticeGenerationPrompt, contentKey, parseGeneratedExercises, type GeneratedExercise } from '../tutoring/practiceGeneration';
import { allowedPracticeTypes, PRACTICE_BATCH_SIZE } from '../tutoring/practiceTypes';
import type { PracticeBatch, PracticeGradeOutcome } from '../tutoring/practiceViews';
import { generateWithActiveProvider, type AiRequest, type AiResult } from './aiService';
import { createNotificationService, type NotificationService } from './notificationService';
import { createCurriculumService } from './curriculumService';
import { gradeExerciseAnswer } from './exerciseGrading';
import { serialized } from './serialized';
import { recordMistakes } from './errorLogService';
import { gradeFreeText, type FreeTextGradeOutcome } from './freeTextGradingService';
import { createProgressService } from './progressService';
import { createUnlockService } from './unlockService';

export type PracticeErrorKind = 'not_found' | 'locked' | 'not_completed' | 'bad_request' | 'ai_failed';

const DEFAULT_CODE: Record<PracticeErrorKind, ErrorCode> = {
  not_found: 'not_found',
  locked: 'level_locked',
  not_completed: 'lesson_not_completed',
  bad_request: 'bad_request',
  ai_failed: 'ai_failed',
};

const STATUS_FOR: Record<PracticeErrorKind, number> = {
  not_found: 404,
  locked: 403,
  not_completed: 409,
  bad_request: 400,
  ai_failed: 502,
};

export class PracticeError extends Error {
  readonly code: ErrorCode;
  constructor(
    message: string,
    readonly kind: PracticeErrorKind,
    code?: ErrorCode,
    readonly params?: ErrorParams
  ) {
    super(message);
    this.code = code ?? DEFAULT_CODE[kind];
  }
}

export function toPracticeErrorResponse(err: unknown): { status: number; body: ApiErrorBody } | null {
  if (!(err instanceof PracticeError)) return null;
  return { status: STATUS_FOR[err.kind], body: errorBodyFor(err) };
}

export interface PracticeDeps {
  // Task 5: the signed-in user; their profile, AI key and (Tasks 6–7) rows.
  userId: string;
  generate?: (request: AiRequest) => Promise<AiResult>;
  gradeFreeText?: (input: FreeTextGradingInput) => Promise<FreeTextGradeOutcome>;
  now?: () => Date;
  // Admin notifications: new AI pool items awaiting review (in-app only).
  notify?: Pick<NotificationService, 'info'>;
  // Listening availability (S7): tests inject fakes for the speech service and the audio cache.
  audio?: AudioAvailabilityDeps;
}

interface PoolRow {
  id: string;
  lesson_id: string;
  type: ExerciseType;
  content: string;
}

interface GenerationFailure {
  message: string;
  code?: ErrorCode;
  params?: ErrorParams;
}

export function createPracticeService(db: Database.Database, deps: PracticeDeps) {
  const generate = deps.generate ?? ((request: AiRequest) => generateWithActiveProvider(db, request, deps.userId));
  const gradeFree = deps.gradeFreeText ?? ((input: FreeTextGradingInput) => gradeFreeText(db, deps.userId, input));
  const now = deps.now ?? (() => new Date());
  const curriculum = createCurriculumService(db);
  const progress = createProgressService(db, { userId: deps.userId });
  const unlocks = createUnlockService(db, { userId: deps.userId });

  // Spec: practice is only for a lesson in an unlocked level with the student's own completion.
  function getPracticeLesson(lessonId: string) {
    const lesson = curriculum.getLesson(lessonId, 'generic'); // getLesson ignores its track argument
    if (!lesson) throw new PracticeError(`Lesson not found: ${lessonId}`, 'not_found');
    if (!unlocks.isLevelUnlocked(lesson.sourceLevel)) {
      throw new PracticeError(`Level ${lesson.sourceLevel} is locked`, 'locked', 'level_locked', { level: lesson.sourceLevel });
    }
    if (!progress.isCompleted(lesson.id)) throw new PracticeError('Finish the lesson first', 'not_completed');
    return lesson;
  }

  function rowToExercise(row: PoolRow): Exercise {
    return { id: row.id, lessonId: row.lesson_id, track: null, type: row.type, content: JSON.parse(row.content) as ExerciseContent };
  }

  // S9: listening exercises are generated only while the speech service is up (their audio must render).
  async function generateMissing(
    lesson: NonNullable<ReturnType<typeof curriculum.getLesson>>,
    need: number,
    speechUp: () => Promise<boolean>
  ): Promise<{ exercises: GeneratedExercise[]; failure: GenerationFailure | null }> {
    const authored = curriculum.getExercises(lesson.id, lesson.track);
    let allowed = allowedPracticeTypes(
      lesson.skill,
      authored.map((e) => e.type)
    );
    if (allowed.includes('audio_questions') && !(await speechUp())) {
      allowed = allowed.filter((t) => t !== 'audio_questions');
      if (allowed.length === 0) {
        return { exercises: [], failure: { message: 'Listening practice needs the speech service, which is unavailable right now', code: 'audio_unavailable' } };
      }
    }
    const reply = await generate(
      buildPracticeGenerationPrompt(
        {
          title: lesson.title,
          level: lesson.sourceLevel,
          skill: lesson.skill,
          explanation: lesson.explanation,
          examples: lesson.examples,
          authoredExercises: authored.map((e) => ({ type: e.type, content: e.content })),
        },
        allowed,
        need
      )
    );
    if (!reply.ok) return { exercises: [], failure: { message: reply.error, code: reply.code, params: reply.params } };
    const parsed = parseGeneratedExercises(reply.text, allowed, lesson.skill);
    if (!parsed) return { exercises: [], failure: { message: 'The AI replied in an unexpected format', code: 'ai_bad_reply' } };

    const pool = db.prepare('SELECT type, content FROM practice_exercises WHERE lesson_id = ?').all(lesson.id) as {
      type: ExerciseType;
      content: string;
    }[];
    const known = new Set([
      ...authored.map((e) => contentKey(e.type, e.content)),
      ...pool.map((row) => contentKey(row.type, JSON.parse(row.content))),
    ]);
    const fresh: GeneratedExercise[] = [];
    for (const exercise of parsed) {
      const key = contentKey(exercise.type, exercise.content);
      if (known.has(key)) continue;
      known.add(key);
      fresh.push(exercise);
      if (fresh.length === need) break;
    }
    return {
      exercises: fresh,
      failure: fresh.length === 0 ? { message: 'The AI could not make new exercises for this lesson right now', code: 'ai_no_exercises' } : null,
    };
  }

  // Spec: Student Flow, "Starting a batch". Unseen pool exercises first; the AI fills the rest. Task 6: "seen" is
  // per user (practice_seen), and S10 serves one user's batches of a lesson one at a time (two tabs).
  function serveBatch(lessonId: string): Promise<PracticeBatch> {
    return serialized(db, `practice:${deps.userId}:${lessonId}`, () => serveBatchNow(lessonId));
  }

  async function serveBatchNow(lessonId: string): Promise<PracticeBatch> {
    const lesson = getPracticeLesson(lessonId);
    const candidates = db
      .prepare(
        `SELECT p.id, p.lesson_id, p.type, p.content FROM practice_exercises p
         WHERE p.lesson_id = ? AND p.review_status != 'rejected'
           AND (p.type != 'flashcard' OR ? = 'vocabulary')
           AND NOT EXISTS (SELECT 1 FROM practice_seen s WHERE s.user_id = ? AND s.practice_exercise_id = p.id)
         ORDER BY p.created_at, p.rowid`
      )
      .all(lesson.id, lesson.skill, deps.userId) as PoolRow[];
    // S9: an unseen listening item that can't be heard right now is skipped and stays unseen.
    let speechAnswer: Promise<boolean> | undefined;
    const speechUp = () => (speechAnswer ??= (deps.audio?.speechUp ?? (() => isSpeechUp(db)))());
    const gate = await resolveAudioGate(
      db,
      candidates.map((row) => ({ type: row.type, content: JSON.parse(row.content) as unknown })),
      { cached: deps.audio?.cached, speechUp }
    );
    const unseen = candidates.filter((row) => gate.usable(row.type, JSON.parse(row.content))).slice(0, PRACTICE_BATCH_SIZE);

    const need = PRACTICE_BATCH_SIZE - unseen.length;
    const generated = need > 0 ? await generateMissing(lesson, need, speechUp) : { exercises: [], failure: null };
    if (unseen.length === 0 && generated.exercises.length === 0) {
      const failure = generated.failure ?? { message: 'No practice exercises could be prepared', code: 'ai_failed' as const };
      throw new PracticeError(failure.message, 'ai_failed', failure.code, failure.params);
    }

    const at = now().toISOString();
    const insert = db.prepare(
      `INSERT INTO practice_exercises (id, lesson_id, type, content, review_status, created_at) VALUES (?, ?, ?, ?, 'unreviewed', ?)`
    );
    const markSeen = db.prepare('INSERT OR IGNORE INTO practice_seen (user_id, practice_exercise_id, served_at) VALUES (?, ?, ?)');
    const served = db.transaction((): PoolRow[] => {
      const rows = [...unseen];
      for (const exercise of generated.exercises) {
        const id = `${lesson.id}__px-${randomSuffix()}`;
        const content = JSON.stringify(exercise.content);
        insert.run(id, lesson.id, exercise.type, content, at);
        rows.push({ id, lesson_id: lesson.id, type: exercise.type, content });
      }
      for (const row of rows) markSeen.run(deps.userId, row.id, at);
      return rows;
    })();
    // Generated listening items queue their audio (they were generated while the service was up).
    const audio = createAudioService(db);
    for (const exercise of generated.exercises) audio.enqueueFromContent(exercise.type, exercise.content);
    const generatedPlayable = generated.exercises.some((e) => e.type === 'audio_questions') ? await speechUp() : false;
    if (generated.exercises.length > 0) {
      const n = generated.exercises.length;
      void (deps.notify ?? createNotificationService(db)).info('pool_items', 'New pool items', `${n} new item${n === 1 ? '' : 's'} to review`);
    }
    return {
      exercises: served.map((row) => toExerciseView(rowToExercise(row), (hash) => gate.playable(hash) || generatedPlayable)),
    };
  }

  // Spec: Student Flow, "Answering". Graded like a lesson answer; nothing is written.
  async function gradeAnswer(practiceExerciseId: string, answer: LessonAnswer): Promise<PracticeGradeOutcome> {
    const row = db
      .prepare('SELECT id, lesson_id, type, content FROM practice_exercises WHERE id = ?')
      .get(practiceExerciseId) as PoolRow | undefined;
    if (!row) throw new PracticeError(`Practice exercise not found: ${practiceExerciseId}`, 'not_found');
    const lesson = getPracticeLesson(row.lesson_id);
    const exercise = rowToExercise(row);
    const graded = await gradeExerciseAnswer(exercise, answer, lesson.sourceLevel, { gradeFreeText: gradeFree });
    if (!graded.ok) {
      if (graded.reason === 'bad_request') throw new PracticeError(graded.message, 'bad_request');
      throw new PracticeError(graded.message, 'ai_failed', graded.code, graded.params);
    }
    // S7: free-text mistakes from lesson content feed the error log; logging never breaks grading.
    recordMistakes(db, deps.userId, 'lesson', graded.mistakes ?? []);
    const reveal = revealFor(exercise);
    return {
      result: graded.result,
      correctAnswer: correctAnswerFor(exercise),
      ...(graded.itemResults ? { itemResults: graded.itemResults } : {}),
      ...(reveal ? { reveal } : {}),
    };
  }

  return { serveBatch, gradeAnswer };
}

export type PracticeService = ReturnType<typeof createPracticeService>;
