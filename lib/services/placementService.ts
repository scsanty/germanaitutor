import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import type Database from 'better-sqlite3';
import type { CefrLevel, Profile } from '../types';
import { gradeFillBlank, gradeMultipleChoice } from '../tutoring/grading';
import type { FreeTextGradingInput } from '../tutoring/freeTextGrading';
import { higherLevel, levelIndex } from '../tutoring/levels';
import { validatePlacementExam, type PlacementQuestion } from '../tutoring/placementExamFormat';
import { maxScore, placedLevel, pointsFor, servedExam, stopReasonAfterAnswer, type PlacementStopReason } from '../tutoring/placementScoring';
import type {
  PlacementAnswer,
  PlacementAnswerRecord,
  PlacementBestResult,
  PlacementOutcome,
  PlacementQuestionView,
  PlacementState,
} from '../tutoring/placementTypes';
import { errorBodyFor, type ApiErrorBody, type ErrorCode, type ErrorParams } from '../tutoring/errorCodes';
import { gradeFreeText, type FreeTextGradeOutcome } from './freeTextGradingService';
import { readFeedback } from '../i18n/localizedText';
import { createProfileService } from './profileService';
import { createUnlockService } from './unlockService';
import { isSpeechUp } from '../speech/speechAvailability';
import { createSpeechClipMaintenance, createSpeechClipService, type SpeechClip } from './speechClipService';

// The speech clips of a placement run live in this scope until the session ends.
const PLACEMENT_SCOPE = 'placement';

export type PlacementExamSource = 'bundled' | 'uploaded';

export type PlacementErrorKind = 'no_exam' | 'no_session' | 'bad_request' | 'grading_failed';

const DEFAULT_CODE: Record<PlacementErrorKind, ErrorCode> = {
  no_exam: 'no_exam',
  no_session: 'no_session',
  bad_request: 'bad_request',
  grading_failed: 'ai_failed',
};

export class PlacementError extends Error {
  readonly code: ErrorCode;
  constructor(
    message: string,
    readonly kind: PlacementErrorKind,
    code?: ErrorCode,
    readonly params?: ErrorParams
  ) {
    super(message);
    this.code = code ?? DEFAULT_CODE[kind];
  }
}

export function toPlacementErrorResponse(err: unknown): { status: number; body: ApiErrorBody } | null {
  if (!(err instanceof PlacementError)) return null;
  const status = err.kind === 'bad_request' ? 400 : err.kind === 'grading_failed' ? 502 : 409;
  return { status, body: errorBodyFor(err) };
}

export interface PlacementDeps {
  // Task 5: the signed-in user (their profile, AI key, and since Task 6 their session and best result). Task 7: always
  // a user; shared-content work with no user (loading the bundled exam at startup) uses createPlacementContent.
  userId: string;
  gradeFreeText?: (input: FreeTextGradingInput) => Promise<FreeTextGradeOutcome>;
  // Asked once, at the start of a session, and only when the exam has spoken items.
  speechUp?: () => Promise<boolean>;
  getSpeechClip?: (id: string) => SpeechClip | null;
  deleteSpeechScope?: (scope: string) => number;
}

interface QuestionRow {
  id: string;
  position: number;
  level: CefrLevel;
  type: PlacementQuestion['type'];
  content: string;
}

interface SessionRow {
  next_position: number;
  score: number;
  mistakes: number;
  answers: string;
  served_ids: string;
}

interface BestRow {
  score: number;
  max_score: number;
  placed_level: CefrLevel;
  stop_reason: PlacementStopReason;
  taken_at: string;
}

// Sessions started before feedback became bilingual hold plain-text feedback.
function readAnswers(stored: string): PlacementAnswerRecord[] {
  return (JSON.parse(stored) as PlacementAnswerRecord[]).map((record) => ({ ...record, feedback: readFeedback(record.feedback) }));
}

function toView(question: PlacementQuestion, position: number, total: number): PlacementQuestionView {
  const base = { id: question.id, position, total, level: question.level };
  const instruction = question.content.instruction ? { instruction: question.content.instruction } : {};
  switch (question.type) {
    case 'multiple_choice':
      return { ...base, type: 'multiple_choice', question: question.content.question, options: question.content.options, ...instruction };
    case 'fill_blank':
      return { ...base, type: 'fill_blank', textWithBlank: question.content.textWithBlank, ...instruction };
    case 'free_text':
      return { ...base, type: 'free_text', prompt: question.content.prompt, ...instruction };
    case 'spoken':
      return { ...base, type: 'spoken', prompt: question.content.prompt, ...instruction };
  }
}

export function createPlacementService(db: Database.Database, deps: PlacementDeps) {
  return buildPlacementService(db, deps);
}

// Task 7: the exam content alone (shared by every user), with no user and so no per-user call to make by mistake.
export function createPlacementContent(db: Database.Database, deps: Omit<PlacementDeps, 'userId'> = {}) {
  const { getExam, replaceExam, syncBundledExam, examSource, questionCount } = buildPlacementService(db, { ...deps, userId: null });
  return { getExam, replaceExam, syncBundledExam, examSource, questionCount };
}

function buildPlacementService(db: Database.Database, deps: Omit<PlacementDeps, 'userId'> & { userId: string | null }) {
  const user = (): string => {
    if (deps.userId === null) throw new Error('This placement call needs a signed-in user');
    return deps.userId;
  };
  const gradeFree = deps.gradeFreeText ?? ((input: FreeTextGradingInput) => gradeFreeText(db, user(), input));
  const profiles = () => createProfileService(db, { userId: user() });
  const unlocks = () => createUnlockService(db, { userId: user() });
  const speechUp = deps.speechUp ?? (() => isSpeechUp(db));
  const speechClips = () => createSpeechClipService(db, { userId: user() });
  const getClip = deps.getSpeechClip ?? ((id: string) => speechClips().getClip(id));
  const deleteClips = deps.deleteSpeechScope ?? ((scope: string) => speechClips().deleteScope(scope));
  // A replaced exam ends every user's test, so every user's placement recordings go (S9: no-user deleteScope).
  const deleteEveryonesClips = deps.deleteSpeechScope ?? ((scope: string) => createSpeechClipMaintenance(db).deleteScopeForEveryone(scope));

  // The questions this session serves (see servedExam).
  function servedFor(session: SessionRow): PlacementQuestion[] {
    return servedExam(getExam(), JSON.parse(session.served_ids) as string[]);
  }

  function getExam(): PlacementQuestion[] {
    const rows = db.prepare('SELECT * FROM placement_questions ORDER BY position').all() as QuestionRow[];
    return rows.map((r) => ({ id: r.id, level: r.level, type: r.type, content: JSON.parse(r.content) }) as PlacementQuestion);
  }

  function questionCount(): number {
    return (db.prepare('SELECT COUNT(*) AS n FROM placement_questions').get() as { n: number }).n;
  }

  function examSource(): PlacementExamSource | null {
    const row = db.prepare('SELECT source FROM placement_exam_meta WHERE id = 1').get() as { source: PlacementExamSource } | undefined;
    return row?.source ?? null;
  }

  function setMeta(source: PlacementExamSource, contentHash: string | null): void {
    db.prepare(
      `INSERT INTO placement_exam_meta (id, source, content_hash) VALUES (1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET source = excluded.source, content_hash = excluded.content_hash`
    ).run(source, contentHash);
  }

  // An attempt in progress was served from the old questions (its served ids), so it goes too, with
  // its speech clips, unless the caller knows the questions are unchanged (a bundled refresh with the
  // same ids).
  function replaceExam(
    questions: PlacementQuestion[],
    options: { source?: PlacementExamSource; contentHash?: string | null; keepSession?: boolean } = {}
  ): void {
    db.transaction(() => {
      // Deliberately every user's session: each was served from the old questions (shared content).
      if (!options.keepSession) db.prepare('DELETE FROM placement_session').run();
      db.prepare('DELETE FROM placement_questions').run();
      const insert = db.prepare('INSERT INTO placement_questions (id, position, level, type, content) VALUES (?, ?, ?, ?, ?)');
      questions.forEach((q, i) => insert.run(q.id, i + 1, q.level, q.type, JSON.stringify(q.content)));
      setMeta(options.source ?? 'uploaded', options.contentHash ?? null);
    })();
    if (!options.keepSession) deleteEveryonesClips(PLACEMENT_SCOPE);
  }

  // Seed time: load the bundled exam into an empty table, and refresh a stored exam that came from
  // an older bundled file. An admin-uploaded exam is never replaced. Installs from before the
  // metadata existed count as bundled when every stored id is one of the bundled file's ids.
  function syncBundledExam(filePath: string): void {
    if (!existsSync(filePath)) return;
    const text = readFileSync(filePath, 'utf8');
    const hash = createHash('sha256').update(text).digest('hex');
    const meta = db.prepare('SELECT source, content_hash FROM placement_exam_meta WHERE id = 1').get() as
      | { source: PlacementExamSource; content_hash: string | null }
      | undefined;
    const stored = getExam();
    if (stored.length > 0 && meta?.source === 'uploaded') return;
    if (stored.length > 0 && meta?.content_hash === hash) return;

    const parsed = validatePlacementExam(JSON.parse(text));
    if (!parsed.ok) throw new Error(`Bundled placement exam is invalid: ${parsed.errors.join('; ')}`);
    const bundled = parsed.questions;

    if (stored.length > 0 && !meta) {
      const bundledIds = new Set(bundled.map((q) => q.id));
      if (!stored.every((q) => bundledIds.has(q.id))) {
        setMeta('uploaded', null);
        return;
      }
    }
    const sameOrder = stored.length === bundled.length && stored.every((q, i) => q.id === bundled[i].id);
    replaceExam(bundled, { source: 'bundled', contentHash: hash, keepSession: sameOrder });
  }

  function getSession(): SessionRow {
    const row = db.prepare('SELECT * FROM placement_session WHERE user_id = ?').get(user()) as SessionRow | undefined;
    if (!row) throw new PlacementError('No placement test is in progress', 'no_session');
    return row;
  }

  // B8: the speech service is asked once. If it is down, the spoken items are left out for this whole session,
  // whatever it does later; thresholds, the maximum and the stop rule all follow what is served.
  async function start(): Promise<PlacementState> {
    const exam = getExam();
    if (exam.length === 0) throw new PlacementError('No placement exam is loaded', 'no_exam');
    const hasSpoken = exam.some((q) => q.type === 'spoken');
    const withSpoken = hasSpoken && (await speechUp());
    const served = hasSpoken && !withSpoken ? exam.filter((q) => q.type !== 'spoken') : exam;
    if (served.length === 0) throw new PlacementError('No placement exam is loaded', 'no_exam');
    deleteClips(PLACEMENT_SCOPE);
    db.prepare(
      `INSERT INTO placement_session (user_id, started_at, next_position, score, mistakes, answers, served_ids)
       VALUES (?, datetime('now'), 1, 0, 0, '[]', ?)
       ON CONFLICT(user_id) DO UPDATE SET started_at = excluded.started_at, next_position = 1, score = 0, mistakes = 0,
         answers = '[]', served_ids = excluded.served_ids`
    ).run(user(), JSON.stringify(served.map((q) => q.id)));
    return { status: 'in_progress', question: toView(served[0], 1, served.length) };
  }

  async function gradeAnswer(question: PlacementQuestion, answer: PlacementAnswer): Promise<PlacementAnswerRecord> {
    const base = {
      questionId: question.id,
      level: question.level,
      type: question.type,
      ...(question.content.instruction ? { instruction: question.content.instruction } : {}),
    };
    if (question.type === 'multiple_choice' && answer.type === 'multiple_choice') {
      const { content } = question;
      return {
        ...base,
        question: content.question,
        given: content.options[answer.selectedIndex] ?? '',
        correctAnswer: content.options[content.correctIndex],
        result: gradeMultipleChoice(content, answer.selectedIndex),
        feedback: null,
      };
    }
    if (question.type === 'fill_blank' && answer.type === 'fill_blank') {
      const { content } = question;
      return {
        ...base,
        question: content.textWithBlank,
        given: answer.text,
        correctAnswer: content.correctAnswer,
        result: gradeFillBlank(content, answer.text),
        feedback: null,
      };
    }
    if (question.type === 'free_text' && answer.type === 'free_text') {
      const { content } = question;
      const graded = await gradeFree({
        prompt: [question.content.instruction?.en, content.prompt].filter(Boolean).join(' — '),
        modelAnswer: content.modelAnswer,
        studentAnswer: answer.text,
        level: question.level,
      });
      if (!graded.ok) throw new PlacementError(graded.error, 'grading_failed', graded.code, graded.params);
      return {
        ...base,
        question: content.prompt,
        given: answer.text,
        correctAnswer: content.modelAnswer,
        result: graded.result,
        feedback: graded.feedback,
      };
    }
    if (question.type === 'spoken' && answer.type === 'spoken') {
      const { content } = question;
      const spokenBase = { ...base, question: content.prompt, correctAnswer: content.modelAnswer };
      // After a speech outage the student can skip the item: no points, and not a mistake (see answer()).
      if ('skipped' in answer) return { ...spokenBase, given: '', result: 'wrong', feedback: null };
      const clip = getClip(answer.clipId);
      if (!clip || clip.role !== 'student' || clip.scope !== PLACEMENT_SCOPE) {
        throw new PlacementError('That recording does not belong to this test', 'bad_request');
      }
      const transcript = clip.transcript?.trim() ?? '';
      if (!transcript) throw new PlacementError('Nothing was recognised in that recording', 'bad_request');
      const graded = await gradeFree({
        prompt: [content.instruction?.en, content.prompt].filter(Boolean).join(' — '),
        modelAnswer: content.modelAnswer,
        studentAnswer: transcript,
        level: question.level,
      });
      if (!graded.ok) throw new PlacementError(graded.error, 'grading_failed', graded.code, graded.params);
      return { ...spokenBase, given: transcript, result: graded.result, feedback: graded.feedback };
    }
    throw new PlacementError('The answer does not match the question type', 'bad_request');
  }

  async function answer(questionId: string, given: PlacementAnswer): Promise<PlacementState> {
    const session = getSession();
    const exam = servedFor(session);
    const question = exam[session.next_position - 1];
    if (!question || question.id !== questionId) {
      throw new PlacementError('That question is not the current one', 'bad_request');
    }
    const record = await gradeAnswer(question, given);

    // Re-read after the await: a double submit may already have moved the test on.
    const current = getSession();
    if (current.next_position !== session.next_position) {
      throw new PlacementError('That question is not the current one', 'bad_request');
    }
    const answered = current.next_position;
    const score = current.score + pointsFor(question.level, record.result);
    const skipped = 'skipped' in given;
    const mistakes = current.mistakes + (record.result === 'wrong' && !skipped ? 1 : 0);
    const records = [...readAnswers(current.answers), record];
    db.prepare('UPDATE placement_session SET next_position = ?, score = ?, mistakes = ?, answers = ? WHERE user_id = ?').run(
      answered + 1,
      score,
      mistakes,
      JSON.stringify(records),
      user()
    );

    const stopReason = stopReasonAfterAnswer(mistakes, answered, exam.length);
    if (stopReason) return { status: 'finished', outcome: finish(stopReason) };
    return { status: 'in_progress', question: toView(exam[answered], answered + 1, exam.length) };
  }

  function stop(): PlacementState {
    getSession();
    return { status: 'finished', outcome: finish('beyond_my_knowledge') };
  }

  function finish(stopReason: PlacementStopReason): PlacementOutcome {
    return db.transaction((): PlacementOutcome => {
      const session = getSession();
      const exam = servedFor(session);
      const placed = placedLevel(session.score, exam);
      const max = maxScore(exam);
      const best = getBestResult();
      const isNewBest = best === null || isBetterResult({ score: session.score, maxScore: max, placedLevel: placed }, best);
      if (isNewBest) {
        db.prepare(
          `INSERT INTO placement_best_result (user_id, score, max_score, placed_level, stop_reason, taken_at)
           VALUES (?, ?, ?, ?, ?, datetime('now'))
           ON CONFLICT(user_id) DO UPDATE SET score = excluded.score, max_score = excluded.max_score,
             placed_level = excluded.placed_level, stop_reason = excluded.stop_reason, taken_at = excluded.taken_at`
        ).run(user(), session.score, max, placed, stopReason);
      }

      const profile = profiles().getProfile();
      let unlockOffer: CefrLevel | null = null;
      if (profile.placementStatus !== 'taken') {
        // First placement: the active level is the placed level (Ruling M-4), but the
        // highest unlocked level never lowers one already open (e.g. from finished lessons).
        // Any notice left over from before is for a level at or below this new highest level,
        // so it is always obsolete here.
        const highest = higherLevel(profile.highestUnlockedLevel, placed);
        profiles().writeLevelState({
          highestUnlockedLevel: highest,
          activeLevel: placed,
          placementStatus: 'taken',
          unlockNoticeLevel: null,
        });
      } else {
        // Retake: unlocks only go up. A higher placement is offered on the end screen too.
        const raised = unlocks().raiseUnlockedLevel(placed, { notify: true });
        if (raised.highestUnlockedLevel !== profile.highestUnlockedLevel) unlockOffer = placed;
      }

      db.prepare('DELETE FROM placement_session WHERE user_id = ?').run(user());
      deleteClips(PLACEMENT_SCOPE);
      return {
        score: session.score,
        maxScore: max,
        placedLevel: placed,
        stopReason,
        answers: readAnswers(session.answers),
        isNewBest,
        unlockOffer,
      };
    })();
  }

  function skip(): Profile {
    const profile = profiles().getProfile();
    if (profile.placementStatus !== 'pending') return profile;
    return profiles().writeLevelState({ placementStatus: 'skipped' });
  }

  // Sessions can serve different question sets (spoken items only when the speech service is up), so raw
  // scores are not comparable: a higher placed level wins, and on the same level the higher share of the
  // session's maximum. A tie keeps the earlier result.
  function isBetterResult(
    next: { score: number; maxScore: number; placedLevel: CefrLevel },
    best: { score: number; maxScore: number; placedLevel: CefrLevel }
  ): boolean {
    const byLevel = levelIndex(next.placedLevel) - levelIndex(best.placedLevel);
    if (byLevel !== 0) return byLevel > 0;
    const share = (r: { score: number; maxScore: number }) => (r.maxScore > 0 ? r.score / r.maxScore : 0);
    return share(next) > share(best);
  }

  function getBestResult(): PlacementBestResult | null {
    const row = db.prepare('SELECT * FROM placement_best_result WHERE user_id = ?').get(user()) as BestRow | undefined;
    if (!row) return null;
    return {
      score: row.score,
      maxScore: row.max_score,
      placedLevel: row.placed_level,
      stopReason: row.stop_reason,
      takenAt: row.taken_at,
    };
  }

  return { getExam, replaceExam, syncBundledExam, examSource, questionCount, start, answer, stop, skip, getBestResult };
}

export type PlacementService = ReturnType<typeof buildPlacementService>;
