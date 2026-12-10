// Server-only. Level exam sittings: starting a block, its parts and drafts, the deadline and auto-submit, background
// grading with retries, and the cooldown. A sitting's parts are teil_attempts of kind 'exam'.
import type Database from 'better-sqlite3';
import { audioHashOf, type AudioAvailabilityDeps } from '../audio/audioAvailability';
import { hasAudio } from '../audio/audioStore';
import { formatId as formatIdOf, readFormat, type ExamBlock, type ExamFormat, type ExamPart } from '../exam/formats';
import type { PracticeResult, SpokenRunView, SpokenTurnView } from '../exam/practiceViews';
import type { TeilSetContent } from '../exam/teilSets';
import { ExamError } from '../levelExam/examError';
import { examSetId } from '../levelExam/examFiles';
import { loadExamNode } from '../levelExam/examNode';
import { blockResult, chooseExam, EXAM_COOLDOWN_HOURS, focusPoints, type BlockId, type BlockResult, type ExamCandidate, type ExamNodeState, type FocusPart, type SittingStatus } from '../levelExam/rules';
import type { LocalizedText } from '../i18n/localizedText';
import { EXAM_CLIP_HOLD_HOURS } from '../speech/clips';
import { isSpeechUp } from '../speech/speechAvailability';
import type { SpokenPartContent } from '../tasks/spoken';
import type { LetterAnswer } from '../tasks/letter';
import type { LetterGrade } from '../writing/letterGrading';
import type { WritingRubric } from '../writing/rubric';
import { viewTask, type TaskAnswer, type TaskView } from '../tasks/taskTypes';
import { cooldownEndsAt } from '../tutoring/testOut';
import type { CefrLevel, Track } from '../types';
import { generateWithActiveProvider, isAiAvailable, type AiRequest, type AiResult } from './aiService';
import { createCertificateService } from './certificateService';
import { createErrorLogService, type TopMistakeItem } from './errorLogService';
import { createExamContentService } from './examContentService';
import { createNotificationService, type NotificationService } from './notificationService';
import { gradeLetterPart, parsePartAnswer, scoreObjective } from './partScoring';
import { PracticeError } from './practiceError';
import { createSpeechClipService } from './speechClipService';
import { createProfileService } from './profileService';
import { createSpokenPartService, spokenStoredResult, type SpokenPartDeps } from './spokenPartService';
import { requireAttempt, round2, setOf, takeGradingLock, type AttemptRow } from './teilAttempts';
import { createUnlockService } from './unlockService';

export interface ExamSittingDeps {
  // Task 5: the signed-in user; their profile, AI key and (Tasks 6–7) rows.
  userId: string;
  generate?: (request: AiRequest) => Promise<AiResult>;
  now?: () => Date;
  // Listening and speaking availability (tests inject fakes).
  audio?: AudioAvailabilityDeps;
  // The spoken parts' voice renderer, clip folder and anchor reader (tests inject them).
  spoken?: Omit<SpokenPartDeps, 'generate' | 'now' | 'attempts' | 'userId'>;
  notify?: Pick<NotificationService, 'raise' | 'resolve' | 'info'>;
  // A new exam when none is left to sit (tests inject a fake).
  exams?: { generateExam(formatId: string): Promise<string> };
  // B1: after a passed block, the level clearing check.
  onPassed?: (format: ExamFormat) => void;
  // S14: after a passed block, the NaDoch certificate (issued only for a generic level passed in both blocks).
  certificates?: { issueIfEligible(track: Track, level: CefrLevel): Promise<unknown> };
  // S7: grading runs after the request, never awaited by it. Tests collect the tasks and run them.
  background?: (task: () => Promise<void>) => void;
}

// The spec's oral expiry: an oral sitting closes 2 h after it started, preparation included (S9).
export const ORAL_EXPIRY_MS = 2 * 3600 * 1000;
// S7: the grading retry back-off in minutes; after the 5th failure the admin is notified and retries go on hourly.
export const GRADING_BACKOFF_MINUTES = [1, 5, 15, 30, 60];
export const GRADING_ALERT_AFTER = 5;
export const NOTES_MAX_LENGTH = 5000;
// Fix round 1 (I3, controller ruling): the client flushes its drafts when the clock reaches zero, so a written
// block takes draft saves this long past its deadline, and its auto-submit (and grading) waits until then.
// Everything else is refused at the deadline itself.
export const DRAFT_GRACE_MS = 15_000;

interface SittingRow {
  id: number;
  exam_id: string;
  format_id: string;
  block: BlockId;
  status: SittingStatus;
  started_at: string;
  deadline_at: string | null;
  finished_at: string | null;
  notes: string | null;
  score: number | null;
  max_score: number | null;
  parts: string | null;
  grading_attempts: number;
  next_grading_at: string | null;
}

// exam_sittings.parts: one entry per part of the block. `submitted` closes the part to further answers;
// `score` is set once the block is graded.
export interface SittingPart {
  partId: string;
  attemptId: number | null;
  submitted: boolean;
  score: number | null;
  maxScore: number;
}

export interface SittingPartView {
  partId: string;
  title: LocalizedText;
  skill: ExamPart['skill'];
  taskType: ExamPart['taskType'];
  minutes: number;
  points: number;
  attemptId: number | null;
  submitted: boolean;
  // Only once the block is graded.
  score: number | null;
  // Task 5: once graded, a letter's or spoken part's stored grade for the results page.
  review?: PartReview;
}

export interface PartReview {
  result: PracticeResult;
  rubric: WritingRubric | null;
  // Spoken parts: the conversation partner, for the result's labels.
  partnerName?: string;
}

// Task 5: the results page's block result: the pass mark, and on a failure the focus points (spec): the parts
// under 60% and the top 5 error-log categories since the sitting started (S13), linked like the Dashboard card.
export type SittingResult = BlockResult & {
  retryAt: string | null;
  passRatio: number;
  passBy: 'block' | 'skill';
  focus?: { weakParts: FocusPart[]; mistakes: TopMistakeItem[] };
};

export interface SittingView {
  id: number;
  examId: string;
  formatId: string;
  track: Track;
  level: CefrLevel;
  block: BlockId;
  status: SittingStatus;
  startedAt: string;
  deadlineAt: string | null;
  finishedAt: string | null;
  // The server's clock, so the client's countdown can correct its own.
  serverNow: string;
  notes: string | null;
  parts: SittingPartView[];
  // Oral: every speaking part's task sheet, for the preparation and the side panel.
  sheets?: { partId: string; view: TaskView }[];
  // Once graded; retryAt is the end of the cooldown of a failed block.
  result?: SittingResult;
  // A passed block in another track: whether that level's NaDoch! exam is open (not locked, not yet passed), so
  // the results page invites to it only then (final review Minor 5).
  nadochOpen?: boolean;
}

export interface PartRun {
  attemptId: number;
  partId: string;
  // Task 5: the part as the runners need it (title, instructions, replays).
  part: ExamPart;
  set: { id: string; view: TaskView };
  minutes: number;
  startedAt: string;
  // The last saved draft (a written part reopened).
  draft: TaskAnswer | null;
  spoken?: SpokenRunView;
}

export interface ExamNodeView {
  formatId: string;
  // The format's name ("telc Deutsch B1").
  name: string;
  state: ExamNodeState;
  blocks: {
    id: BlockId;
    title: LocalizedText;
    minutes: number;
    prepMinutes: number | null;
    passRatio: number;
    passBy: 'block' | 'skill';
    parts: { id: string; title: LocalizedText; skill: ExamPart['skill']; minutes: number; points: number }[];
  }[];
}

const OPEN = "('preparing','in_progress','grading')";
const iso = (ms: number) => new Date(ms).toISOString();
const deadlinePassed = () => new ExamError('Time is up for this part of the exam', 'bad_request', 'exam_deadline_passed');
const audioUnavailable = () => new ExamError("This exam's audio isn't available right now", 'unavailable', 'audio_unavailable');
const notInSitting = () => new ExamError('That part is not in this sitting', 'not_found');
const alreadySubmitted = () => new ExamError('This part is already submitted', 'bad_request');
// Fix round 1: what a part scores when its grading could not finish within EXAM_CLIP_HOLD_HOURS of the block's end.
const NOT_GRADED = { en: 'This part could not be graded in time, so it scores 0.', de: 'Dieser Teil konnte nicht rechtzeitig bewertet werden und zählt 0 Punkte.' };

// Review: two starts at the same moment must not generate two exams. Starts of one format run one at a time
// (per database handle, in this process); the open-sitting index guards the rest.
const startQueues = new WeakMap<Database.Database, Map<string, Promise<unknown>>>();
function serialized<T>(db: Database.Database, key: string, task: () => Promise<T>): Promise<T> {
  let queue = startQueues.get(db);
  if (!queue) startQueues.set(db, (queue = new Map()));
  const run = (queue.get(key) ?? Promise.resolve()).then(task, task);
  const tail = run.catch(() => undefined);
  queue.set(key, tail);
  void tail.then(() => {
    if (queue.get(key) === tail) queue.delete(key);
  });
  return run;
}

export function createExamSittingService(db: Database.Database, deps: ExamSittingDeps) {
  const generate = deps.generate ?? ((request: AiRequest) => generateWithActiveProvider(db, request, deps.userId));
  const clock = deps.now ?? (() => new Date());
  const cached = deps.audio?.cached ?? hasAudio;
  const askSpeech = deps.audio?.speechUp ?? (() => isSpeechUp(db));
  // B2 + S10: the exam's own spoken instance acts only on exam attempts.
  const spoken = createSpokenPartService(db, { ...deps.spoken, userId: deps.userId, generate, now: clock, attempts: 'exam' });
  const notify = () => deps.notify ?? createNotificationService(db);
  const exams = () => deps.exams ?? createExamContentService(db, { userId: deps.userId, generate, now: clock });
  const onPassed = deps.onPassed ?? ((format: ExamFormat) => void createUnlockService(db, { userId: deps.userId }).checkLevelFinishedAfterCompletion(format.level));
  const certificates = () => deps.certificates ?? createCertificateService(db, { userId: deps.userId, now: clock });
  const background =
    deps.background ??
    ((task: () => Promise<void>) => {
      void task().catch((err) => console.error('Exam grading failed:', err));
    });
  // One speech check per request.
  const speechCheck = () => {
    let answer: Promise<boolean> | undefined;
    return () => (answer ??= askSpeech());
  };

  // Task 5 (plan-7 carry, B3): the user's own sittings only; another user's id reads as not found (404).
  const getRow = (id: number) =>
    Number.isInteger(id) ? (db.prepare('SELECT * FROM exam_sittings WHERE id = ? AND user_id = ?').get(id, deps.userId) as SittingRow | undefined) : undefined;
  function requireRow(id: number): SittingRow {
    const row = getRow(id);
    if (!row) throw new ExamError('Sitting not found', 'not_found');
    return row;
  }
  const partsOf = (row: SittingRow) => JSON.parse(row.parts ?? '[]') as SittingPart[];
  const writeParts = (id: number, parts: SittingPart[]) => db.prepare('UPDATE exam_sittings SET parts = ? WHERE id = ?').run(JSON.stringify(parts), id);
  function formatOf(row: SittingRow): ExamFormat {
    const format = readFormat(row.format_id);
    if (!format) throw new ExamError(`Unknown exam format: ${row.format_id}`, 'not_found');
    return format;
  }
  const blockOf = (format: ExamFormat, id: BlockId) => format.blocks.find((b) => b.id === id)!;
  const partDef = (format: ExamFormat, partId: string) => format.parts.find((p) => p.id === partId)!;
  // B12: the user's own AI key decides, never any active key in the database.
  const aiReady = () => isAiAvailable(db, deps.userId);
  const listeningParts = (format: ExamFormat, block: ExamBlock) => block.partIds.map((id) => partDef(format, id)).filter((p) => p.taskType === 'audio_questions');

  function resultOf(format: ExamFormat, block: BlockId, parts: SittingPart[]): BlockResult {
    return blockResult(
      parts.map((p) => ({ skill: partDef(format, p.partId).skill, score: p.score ?? 0, maxScore: p.maxScore })),
      blockOf(format, block)
    );
  }

  function view(row: SittingRow): SittingView {
    const format = formatOf(row);
    const graded = row.status === 'passed' || row.status === 'failed';
    const entries = partsOf(row);
    const parts = entries.map((p): SittingPartView => {
      const def = partDef(format, p.partId);
      const review = graded && p.attemptId ? partReview(def, p.attemptId) : undefined;
      return {
        partId: p.partId,
        title: def.title,
        skill: def.skill,
        taskType: def.taskType,
        minutes: def.minutes,
        points: def.points,
        attemptId: p.attemptId,
        submitted: p.submitted,
        score: graded ? p.score : null,
        ...(review ? { review } : {}),
      };
    });
    const sheets =
      row.block === 'oral'
        ? entries.map((p) => {
            const set = setOf(db, examSetId(row.exam_id, p.partId));
            return { partId: p.partId, view: viewTask(set.taskType, set.content) };
          })
        : undefined;
    const retryAt = row.status === 'failed' && row.finished_at ? cooldownEndsAt(row.finished_at, EXAM_COOLDOWN_HOURS) : null;
    const nadoch = row.status === 'passed' && format.track !== 'generic' ? loadExamNode(db, deps.userId, 'generic', format.level, clock()).status : null;
    return {
      id: row.id,
      examId: row.exam_id,
      formatId: row.format_id,
      track: format.track,
      level: format.level,
      block: row.block,
      status: row.status,
      startedAt: row.started_at,
      deadlineAt: row.deadline_at,
      finishedAt: row.finished_at,
      serverNow: clock().toISOString(),
      notes: row.notes,
      parts,
      ...(sheets ? { sheets } : {}),
      ...(graded ? { result: sittingResult(row, format, parts, retryAt) } : {}),
      ...(nadoch ? { nadochOpen: nadoch !== 'locked' && nadoch !== 'passed' } : {}),
    };
  }

  function sittingResult(row: SittingRow, format: ExamFormat, parts: SittingPartView[], retryAt: string | null): SittingResult {
    const block = blockOf(format, row.block);
    const result = { ...resultOf(format, row.block, partsOf(row)), retryAt, passRatio: block.passRatio, passBy: block.passBy ?? 'block' };
    if (result.passed) return result;
    const weak = parts.map((p) => ({ partId: p.partId, title: p.title, percent: p.points > 0 ? Math.round(((p.score ?? 0) / p.points) * 100) : 0 }));
    const language = createProfileService(db, { userId: deps.userId }).getProfile().uiLanguage;
    const mistakes = createErrorLogService(db, { userId: deps.userId, now: clock }).topMistakeItems({ since: new Date(row.started_at), track: format.track, level: format.level, language });
    return { ...result, focus: focusPoints(weak, mistakes) };
  }

  // A graded letter or spoken part replays its stored grade (the conversation itself is gone).
  function partReview(part: ExamPart, attemptId: number): PartReview | undefined {
    if (part.taskType !== 'letter' && part.taskType !== 'spoken') return undefined;
    const row = requireAttempt(db, attemptId);
    if (!row.finished_at || !row.result) return undefined;
    const set = setOf(db, row.set_id);
    const rubric = part.rubric ?? null;
    if (part.taskType === 'spoken') return { result: spokenStoredResult(row, set), rubric, partnerName: (set.content as SpokenPartContent).partner.name };
    const answer = JSON.parse(row.answers ?? 'null') as LetterAnswer | null;
    const letter = JSON.parse(row.result) as LetterGrade;
    return {
      rubric,
      result: { attemptId, score: row.score ?? 0, maxScore: row.max_score ?? part.points, overtimeSeconds: 0, review: [], letter, text: answer?.text ?? '', taskIndex: answer?.taskIndex ?? 0, tips: set.explanations },
    };
  }

  function requireFormat(track: Track, level: CefrLevel): ExamFormat {
    const format = typeof track === 'string' && typeof level === 'string' ? readFormat(formatIdOf(track, level)) : null;
    if (!format) throw new ExamError('There is no such exam', 'not_found');
    return format;
  }

  async function node(track: Track, level: CefrLevel): Promise<ExamNodeView> {
    const format = requireFormat(track, level);
    closeDue(format.id);
    return {
      formatId: format.id,
      name: format.name,
      state: loadExamNode(db, deps.userId, track, level, clock()),
      blocks: format.blocks.map((b) => ({
        id: b.id,
        title: b.title,
        minutes: b.minutes,
        prepMinutes: b.id === 'oral' ? (b.prepMinutes ?? 0) : null,
        passRatio: b.passRatio,
        passBy: b.passBy ?? 'block',
        parts: b.partIds.map((id) => {
          const p = partDef(format, id);
          return { id, title: p.title, skill: p.skill, minutes: p.minutes, points: p.points };
        }),
      })),
    };
  }

  // The node must not be locked, the block not passed, and its cooldown over.
  function refuseUnlessStartable(format: ExamFormat, block: BlockId): void {
    const state = loadExamNode(db, deps.userId, format.track, format.level, clock());
    if (state.status === 'locked') throw new ExamError('This exam is still locked', 'unavailable', 'exam_locked');
    const own = 'blocks' in state ? state.blocks.find((b) => b.block === block) : undefined;
    if (own?.passed) throw new ExamError('This block is already passed', 'bad_request', 'exam_passed');
    if (own?.retryAt) throw new ExamError('This block can be taken again later', 'bad_request', 'exam_cooldown', { retryAt: own.retryAt });
  }

  // Spec (Exam selection): a reserved exam not yet sat for this block, then a generated one, else a new one.
  async function pickExam(format: ExamFormat, block: ExamBlock, speechUp: () => Promise<boolean>): Promise<string> {
    const candidates = db.prepare('SELECT id, kind, review_status AS reviewStatus FROM exams WHERE format_id = ?').all(format.id) as ExamCandidate[];
    // Review I1: the exams this user has sat; another user's sittings don't use up this user's choice.
    const sat = db.prepare('SELECT DISTINCT exam_id FROM exam_sittings WHERE format_id = ? AND block = ? AND user_id = ?').all(format.id, block.id, deps.userId) as { exam_id: string }[];
    const chosen = chooseExam(candidates, new Set(sat.map((s) => s.exam_id)));
    if (chosen) return chosen;
    // A new exam's listening audio isn't rendered yet, so it plays only through the speech service.
    if (listeningParts(format, block).length > 0 && !(await speechUp())) throw audioUnavailable();
    return exams().generateExam(format.id);
  }

  // B6: the chosen exam's own listening sets: each cached, or the speech service up to render it.
  async function requireAudio(format: ExamFormat, block: ExamBlock, examId: string, speechUp: () => Promise<boolean>): Promise<void> {
    for (const part of listeningParts(format, block)) {
      const set = setOf(db, examSetId(examId, part.id));
      const hash = audioHashOf(set.taskType, set.content);
      if (hash === null || (!cached(hash) && !(await speechUp()))) throw audioUnavailable();
    }
  }

  // Written: one countdown for the block. Oral (S9): preparation first when the format has it, then 2 h from the start.
  function insertSitting(format: ExamFormat, block: ExamBlock, examId: string): SittingRow {
    const now = clock().getTime();
    const prep = block.id === 'oral' ? (block.prepMinutes ?? 0) : 0;
    const status: SittingStatus = prep > 0 ? 'preparing' : 'in_progress';
    const deadline = block.id === 'written' ? now + block.minutes * 60_000 : prep > 0 ? now + prep * 60_000 : now + ORAL_EXPIRY_MS;
    const parts: SittingPart[] = block.partIds.map((partId) => ({ partId, attemptId: null, submitted: false, score: null, maxScore: partDef(format, partId).points }));
    try {
      const info = db
        // Task 5 (B12): the sitting records its user, so the worker grades it with that user's key (sittingSweeper).
        .prepare('INSERT INTO exam_sittings (user_id, exam_id, format_id, block, status, started_at, deadline_at, parts) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .run(deps.userId, examId, format.id, block.id, status, iso(now), iso(deadline), JSON.stringify(parts));
      return requireRow(Number(info.lastInsertRowid));
    } catch (err) {
      // S4: another process started this block first; the open-sitting index refused the second row.
      const running = db
        .prepare("SELECT * FROM exam_sittings WHERE format_id = ? AND block = ? AND user_id = ? AND status IN ('preparing','in_progress')")
        .get(format.id, block.id, deps.userId) as SittingRow | undefined;
      if (running) return running;
      throw err;
    }
  }

  // Review Focus 3: a running sitting of the block is returned. One block runs at a time: the other block's open
  // sitting (or this block's grading one) refuses the start.
  async function start(track: Track, level: CefrLevel, blockId: BlockId): Promise<SittingView> {
    const format = requireFormat(track, level);
    const block = format.blocks.find((b) => b.id === blockId);
    if (!block) throw new ExamError('There is no such block', 'not_found');
    return serialized(db, format.id, async () => {
      closeDue(format.id);
      // Review I1: only this user's open sittings return a view or refuse the start; another user's never do.
      const open = db
        .prepare(`SELECT * FROM exam_sittings WHERE format_id = ? AND user_id = ? AND status IN ${OPEN} ORDER BY id`)
        .all(format.id, deps.userId) as SittingRow[];
      const own = open.find((r) => r.block === block.id && r.status !== 'grading');
      if (own) return view(own);
      if (open.length > 0) throw new ExamError('Another part of this exam is still running or being graded', 'unavailable', 'exam_in_progress');
      refuseUnlessStartable(format, block.id);
      // S6: every block has a letter or spoken part to grade.
      if (!aiReady()) throw new ExamError('No AI provider is set up', 'unavailable', 'no_provider');
      const speechUp = speechCheck();
      if (block.id === 'oral' && !(await speechUp())) throw new ExamError("The speech service isn't available right now", 'unavailable', 'speech_unavailable');
      const examId = await pickExam(format, block, speechUp);
      await requireAudio(format, block, examId, speechUp);
      return view(insertSitting(format, block, examId));
    });
  }

  async function get(id: number): Promise<SittingView> {
    return view(closeIfDue(requireRow(id)));
  }

  // Answers are taken only while the sitting runs and before its deadline (auto-submit closes it first).
  function requireRunning(id: number, opts: { draftGrace?: boolean } = {}): { row: SittingRow; format: ExamFormat } {
    const row = closeIfDue(requireRow(id));
    if (row.status === 'in_progress') {
      const lateBy = clock().getTime() - Date.parse(row.deadline_at!);
      if (lateBy >= (opts.draftGrace ? DRAFT_GRACE_MS : 0)) throw deadlinePassed();
      return { row, format: formatOf(row) };
    }
    if (row.status === 'preparing') throw new ExamError('The exam has not begun yet', 'bad_request');
    if (row.finished_at !== null && row.finished_at === row.deadline_at) throw deadlinePassed();
    throw new ExamError('This sitting is finished', 'bad_request');
  }

  function entryOf(row: SittingRow, attemptId: number): SittingPart {
    const entry = Number.isInteger(attemptId) ? partsOf(row).find((p) => p.attemptId === attemptId) : undefined;
    if (!entry) throw notInSitting();
    if (entry.submitted) throw alreadySubmitted();
    return entry;
  }

  const markSubmitted = (id: number, attemptId: number) =>
    writeParts(id, partsOf(requireRow(id)).map((p) => (p.attemptId === attemptId ? { ...p, submitted: true } : p)));

  // Drops a part's attempt (a spoken part whose conversation couldn't open, or whose clips expired) so it opens anew.
  function forget(id: number, partId: string, attemptId: number): void {
    writeParts(id, partsOf(requireRow(id)).map((p) => (p.partId === partId && p.attemptId === attemptId ? { ...p, attemptId: null } : p)));
    spoken.discard(attemptId);
  }

  // Each part's attempt is created when it is first opened; reopening returns it with its draft.
  async function openPart(id: number, partId: string): Promise<PartRun> {
    const { row, format } = requireRunning(id);
    const entry = partsOf(row).find((p) => p.partId === partId);
    if (!entry) throw notInSitting();
    if (entry.submitted) throw alreadySubmitted();
    const part = partDef(format, partId);
    const setId = examSetId(row.exam_id, partId);
    const set = setOf(db, setId);
    const { attemptId, created } = db.transaction(() => {
      const current = partsOf(requireRow(id)).find((p) => p.partId === partId)!;
      if (current.attemptId) return { attemptId: current.attemptId, created: false };
      const info = db
        // S9 (review M1): the attempt records its user, so only they can record into or delete its scope.
        .prepare("INSERT INTO teil_attempts (user_id, format_id, part_id, set_id, kind, mock_id, max_score, started_at) VALUES (?, ?, ?, ?, 'exam', NULL, ?, ?)")
        .run(deps.userId, format.id, partId, setId, part.points, clock().toISOString());
      const newId = Number(info.lastInsertRowid);
      writeParts(id, partsOf(requireRow(id)).map((p) => (p.partId === partId ? { ...p, attemptId: newId } : p)));
      return { attemptId: newId, created: true };
    })();
    const attempt = requireAttempt(db, attemptId);
    const up = set.taskType === 'audio_questions' ? await askSpeech() : false;
    const run = { attemptId, partId, part, set: { id: setId, view: viewTask(set.taskType, set.content, (hash) => up || cached(hash)) }, minutes: part.minutes, startedAt: attempt.started_at };
    if (set.taskType !== 'spoken') return { ...run, draft: attempt.answers ? parsePartAnswer(set, JSON.parse(attempt.answers)) : null };
    if (created) {
      try {
        return { ...run, draft: null, spoken: await spoken.open(attemptId, set.content as SpokenPartContent) };
      } catch (err) {
        forget(id, partId, attemptId);
        throw err;
      }
    }
    try {
      return { ...run, draft: null, spoken: spoken.view(attemptId) };
    } catch (err) {
      // S10: a part left mid-way whose clips have expired starts again.
      if (!(err instanceof PracticeError && err.kind === 'not_found')) throw err;
      forget(id, partId, attemptId);
      return openPart(id, partId);
    }
  }

  function draftAnswer(attemptId: number, raw: unknown): { attempt: AttemptRow; set: TeilSetContent; answer: TaskAnswer } {
    const attempt = requireAttempt(db, attemptId);
    const set = setOf(db, attempt.set_id);
    if (set.taskType === 'spoken') throw new ExamError('A spoken part is answered by speaking', 'bad_request');
    const answer = parsePartAnswer(set, raw);
    if (!answer) throw new ExamError('The answers do not fit this task', 'bad_request');
    return { attempt, set, answer };
  }

  // S8: the client saves each part's draft every 10 s; auto-submit takes the last one.
  async function saveDraft(id: number, attemptId: number, draft: unknown): Promise<{ savedAt: string }> {
    const { row } = requireRunning(id, { draftGrace: true });
    entryOf(row, attemptId);
    const { answer } = draftAnswer(attemptId, draft);
    db.prepare('UPDATE teil_attempts SET answers = ? WHERE id = ? AND finished_at IS NULL').run(JSON.stringify(answer), attemptId);
    return { savedAt: clock().toISOString() };
  }

  // An objective part is scored now; a letter is kept for grading with the block (spec: graded after submission).
  // The last part submitted closes the block.
  async function submitPart(id: number, attemptId: number, answers: unknown): Promise<SittingView> {
    const { row, format } = requireRunning(id);
    entryOf(row, attemptId);
    const { attempt, set, answer } = draftAnswer(attemptId, answers);
    const at = clock().toISOString();
    db.transaction(() => {
      if (answer.type === 'letter') {
        db.prepare('UPDATE teil_attempts SET answers = ? WHERE id = ? AND finished_at IS NULL').run(JSON.stringify(answer), attemptId);
      } else {
        const { score } = scoreObjective(set, partDef(format, attempt.part_id), answer);
        writeObjective(attemptId, score, attempt.max_score, at, answer);
      }
      markSubmitted(id, attemptId);
    })();
    closeIfAllSubmitted(id);
    return view(requireRow(id));
  }

  const writeObjective = (attemptId: number, score: number, maxScore: number | null, at: string, answer: TaskAnswer | null) =>
    db
      .prepare('UPDATE teil_attempts SET score = ?, max_score = ?, overtime_seconds = 0, finished_at = ?, answers = ? WHERE id = ? AND finished_at IS NULL')
      .run(score, maxScore, at, answer ? JSON.stringify(answer) : null, attemptId);

  function closeIfAllSubmitted(id: number): void {
    const row = requireRow(id);
    if (row.status === 'in_progress' && partsOf(row).every((p) => p.submitted)) close(row, clock().toISOString());
  }

  // S10: the exam's spoken routes check the sitting first, then run the spoken part as practice does.
  async function spokenTurn(id: number, attemptId: number, clipId: string) {
    const { row } = requireRunning(id);
    entryOf(row, attemptId);
    return spoken.turn(attemptId, clipId);
  }

  // Finish closes the conversation and grades it now; a failed grading is retried with the block.
  async function spokenFinish(id: number, attemptId: number): Promise<{ turns: SpokenTurnView[]; sitting: SittingView }> {
    const { row } = requireRunning(id);
    entryOf(row, attemptId);
    markSubmitted(id, attemptId);
    let turns: SpokenTurnView[] = [];
    try {
      turns = (await spoken.finish(attemptId, { allowExpired: true, allowEmpty: true })).spoken?.turns ?? [];
    } catch (err) {
      if (!(err instanceof PracticeError)) throw err;
      try {
        turns = spoken.view(attemptId).turns;
      } catch {
        turns = [];
      }
    }
    closeIfAllSubmitted(id);
    return { turns, sitting: view(requireRow(id)) };
  }

  // Oral notes, plain text, kept on the sitting through the preparation and the speaking parts.
  async function saveNotes(id: number, notes: unknown): Promise<{ notes: string }> {
    if (typeof notes !== 'string' || notes.length > NOTES_MAX_LENGTH) throw new ExamError('Notes must be text of at most 5000 characters', 'bad_request');
    const row = closeIfDue(requireRow(id));
    if (row.block !== 'oral') throw new ExamError('Only the oral block has notes', 'bad_request');
    if (row.status !== 'preparing' && row.status !== 'in_progress') throw deadlinePassed();
    db.prepare("UPDATE exam_sittings SET notes = ? WHERE id = ? AND status IN ('preparing','in_progress')").run(notes, id);
    return { notes };
  }

  // "Start the exam" ends the preparation early; the 2 h expiry counts from the sitting's start.
  async function begin(id: number): Promise<SittingView> {
    const row = closeIfDue(requireRow(id));
    if (row.block !== 'oral') throw new ExamError('Only the oral block has a preparation', 'bad_request');
    if (row.status === 'preparing') toSpeaking(row);
    else if (row.status !== 'in_progress') throw new ExamError('This sitting is finished', 'bad_request');
    return view(closeIfDue(requireRow(id)));
  }

  const toSpeaking = (row: SittingRow) =>
    db
      .prepare("UPDATE exam_sittings SET status = 'in_progress', deadline_at = ? WHERE id = ? AND status = 'preparing'")
      .run(iso(Date.parse(row.started_at) + ORAL_EXPIRY_MS), row.id);

  // The student ends the block early: whatever is answered is submitted.
  async function finish(id: number): Promise<SittingView> {
    const { row } = requireRunning(id);
    close(row, clock().toISOString());
    return view(requireRow(id));
  }

  // Auto-submit, on every read and from the worker: preparation over → speaking; past the deadline → closed.
  function closeIfDue(row: SittingRow): SittingRow {
    const now = clock().getTime();
    if (row.status === 'preparing' && Date.parse(row.deadline_at!) <= now) {
      toSpeaking(row);
      row = requireRow(row.id);
    }
    // A written block closes once its draft grace is over; it still finishes at its deadline.
    const grace = row.block === 'written' ? DRAFT_GRACE_MS : 0;
    if (row.status === 'in_progress' && Date.parse(row.deadline_at!) + grace <= now) {
      close(row, row.deadline_at!);
      row = requireRow(row.id);
    }
    return row;
  }

  // S7: objective parts are scored from their last draft (none: 0), letters keep their drafts, and the sitting
  // goes to grading with a guarded update. The AI grading runs afterwards, never inside the request.
  function close(row: SittingRow, finishedAt: string): boolean {
    const format = formatOf(row);
    const closed = db.transaction(() => {
      const current = requireRow(row.id);
      if (current.status !== 'in_progress' && current.status !== 'preparing') return false;
      const parts = partsOf(current).map((p) => ({ ...p, submitted: true }));
      for (const p of parts) if (p.attemptId) scoreOpenObjective(format, p.attemptId, finishedAt);
      // The first retry slot, in case the process stops before the background grading ends.
      const retryAt = iso(clock().getTime() + GRADING_BACKOFF_MINUTES[0] * 60_000);
      db.prepare(`UPDATE exam_sittings SET status = 'grading', finished_at = ?, parts = ?, next_grading_at = ? WHERE id = ? AND status IN ('preparing','in_progress')`).run(
        finishedAt,
        JSON.stringify(parts),
        retryAt,
        row.id
      );
      return true;
    })();
    if (closed) background(() => gradeSitting(row.id));
    return closed;
  }

  function scoreOpenObjective(format: ExamFormat, attemptId: number, at: string): void {
    const attempt = requireAttempt(db, attemptId);
    if (attempt.finished_at) return;
    const set = setOf(db, attempt.set_id);
    if (set.taskType === 'letter' || set.taskType === 'spoken') return;
    const draft = attempt.answers ? parsePartAnswer(set, JSON.parse(attempt.answers)) : null;
    const score = draft ? scoreObjective(set, partDef(format, attempt.part_id), draft).score : 0;
    writeObjective(attemptId, score, attempt.max_score, at, draft);
  }

  // Task 5 (B12): only this user's sittings. Closing one starts its grading with this service's AI key, so another
  // user's sitting must never be closed here; the worker closes those with their own user's service.
  function closeDue(formatId: string): number {
    const rows = db
      .prepare(`SELECT * FROM exam_sittings WHERE status IN ('preparing','in_progress') AND deadline_at <= ? AND format_id = ? AND user_id = ? ORDER BY id`)
      .all(clock().toISOString(), formatId, deps.userId) as SittingRow[];
    return rows.filter((row) => closeIfDue(row).status === 'grading').length;
  }

  // A part's score, 'pending' while another grader holds it, or 'failed' when its AI grading failed.
  // Fix round 1: oral grading always ends. Spoken parts grade from the clips that still exist (the sweep holds them
  // for EXAM_CLIP_HOLD_HOURS while the sitting grades); past that bound (`givingUp`) a spoken part whose grading
  // still fails scores 0 instead of failing again. Letters never give up (final review I3).
  async function gradePart(format: ExamFormat, attemptId: number, givingUp: boolean): Promise<number | 'pending' | 'failed'> {
    const attempt = requireAttempt(db, attemptId);
    if (attempt.finished_at) return attempt.score ?? 0;
    const set = setOf(db, attempt.set_id);
    const part = partDef(format, attempt.part_id);
    if (set.taskType === 'spoken') {
      try {
        // B2: closed at the deadline or after a long block, and a silent part scores 0.
        return (await spoken.finish(attemptId, { allowExpired: true, allowEmpty: true, allowMissingClips: true })).score;
      } catch (err) {
        if (err instanceof PracticeError && err.code === 'spoken_grading') return 'pending';
        console.error(`Grading exam part ${attemptId} failed:`, err);
        if (!givingUp) return 'failed';
        try {
          return (await spoken.finish(attemptId, { allowExpired: true, forceEmpty: NOT_GRADED })).score;
        } catch {
          return 'pending';
        }
      }
    }
    if (set.taskType !== 'letter') {
      scoreOpenObjective(format, attemptId, clock().toISOString());
      return requireAttempt(db, attemptId).score ?? 0;
    }
    // Review Focus 1: the submitted or last drafted letter is graded; none at all is an empty letter.
    const raw = attempt.answers ? parsePartAnswer(set, JSON.parse(attempt.answers)) : null;
    const answer = raw?.type === 'letter' ? raw : { type: 'letter' as const, taskIndex: 0, text: '' };
    const unlock = takeGradingLock(db, attemptId, clock());
    if (!unlock) return 'pending';
    try {
      const grade = await gradeLetterPart(db, { format, part, set, answer }, { userId: deps.userId, generate, now: clock });
      db.prepare(
        `UPDATE teil_attempts SET score = ?, max_score = ?, overtime_seconds = 0, finished_at = ?, answers = ?, result = ?, grading_started_at = NULL
         WHERE id = ? AND finished_at IS NULL`
      ).run(round2(grade.points), part.points, clock().toISOString(), JSON.stringify(answer), JSON.stringify(grade), attemptId);
      return requireAttempt(db, attemptId).score ?? 0;
    } catch (err) {
      // Final review I3: a letter's text is kept, so it is never given up on: it retries hourly (the admin is
      // alerted after the 5th failure) and is never scored 0 because the AI was unavailable.
      console.error(`Grading exam letter ${attemptId} failed:`, err);
      return 'failed';
    } finally {
      unlock();
    }
  }

  // S7: grades the letter and spoken parts still open, then writes the block result with a guarded update.
  async function gradeSitting(id: number): Promise<void> {
    const row = getRow(id);
    if (!row || row.status !== 'grading') return;
    const format = formatOf(row);
    const givingUp = row.finished_at !== null && Date.parse(row.finished_at) <= clock().getTime() - EXAM_CLIP_HOLD_HOURS * 3600_000;
    const parts: SittingPart[] = [];
    let failed = false;
    let pending = false;
    for (const entry of partsOf(row)) {
      const outcome = entry.attemptId ? await gradePart(format, entry.attemptId, givingUp) : 0;
      if (outcome === 'failed') failed = true;
      if (outcome === 'pending') pending = true;
      parts.push({ ...entry, score: typeof outcome === 'number' ? outcome : null });
    }
    if (failed) return recordFailure(row);
    if (pending) return;
    const result = resultOf(format, row.block, parts);
    const written = db
      .prepare("UPDATE exam_sittings SET status = ?, score = ?, max_score = ?, parts = ?, next_grading_at = NULL WHERE id = ? AND status = 'grading'")
      .run(result.passed ? 'passed' : 'failed', result.score, result.maxScore, JSON.stringify(parts), id).changes;
    if (written === 0) return;
    // Final review Minor 1: the level clearing and the certificate come first, so a slow or throwing notifier can
    // neither delay nor skip them.
    if (result.passed) {
      try {
        onPassed(format);
      } catch (err) {
        console.error('The level clearing check failed:', err);
      }
      // Spec: a signing or PDF failure still records the pass; Profile then offers to issue the certificate.
      try {
        await certificates().issueIfEligible(format.track, format.level);
      } catch (err) {
        console.error('Issuing the certificate failed:', err);
      }
    }
    // S10 + spec retention: the recordings and transcripts go once the block is graded.
    const clips = createSpeechClipService(db, { userId: deps.userId, provider: deps.spoken?.provider, dir: deps.spoken?.clipsDir, now: clock });
    const spokenParts = parts.filter((x) => x.attemptId && partDef(format, x.partId).taskType === 'spoken');
    for (const p of spokenParts) {
      try {
        clips.deleteScope(`teil:${p.attemptId}`);
      } catch (err) {
        console.error('Deleting exam recordings failed:', err);
      }
    }
    try {
      await notify().resolve(`exam_grading:${id}`);
    } catch (err) {
      console.error('Resolving the exam grading alert failed:', err);
    }
    if (givingUp && spokenParts.length > 0) {
      try {
        await notify().info(
          'exam_grading_failed',
          'Exam graded late',
          `Exam sitting ${id} (${row.format_id}, ${row.block} block) was graded more than ${EXAM_CLIP_HOLD_HOURS} h after it ended: expired recordings and speaking parts that could not be graded scored 0. Result: ${result.score} of ${result.maxScore}.`
        );
      } catch (err) {
        console.error('Telling the admin about a late exam grade failed:', err);
      }
    }
  }

  async function recordFailure(row: SittingRow): Promise<void> {
    const attempts = row.grading_attempts + 1;
    const wait = GRADING_BACKOFF_MINUTES[Math.min(attempts, GRADING_BACKOFF_MINUTES.length) - 1];
    db.prepare("UPDATE exam_sittings SET grading_attempts = ?, next_grading_at = ? WHERE id = ? AND status = 'grading'").run(
      attempts,
      iso(clock().getTime() + wait * 60_000),
      row.id
    );
    if (attempts !== GRADING_ALERT_AFTER) return;
    await notify().raise(
      'exam_grading_failed',
      `exam_grading:${row.id}`,
      'Exam grading failed',
      `Grading exam sitting ${row.id} (${row.format_id}, ${row.block} block) failed ${attempts} times. It is retried every hour; check the AI provider. The student sees "Your results are being prepared".`
    );
  }

  // The worker (lib/levelExam/sittingSweeper.ts, B12): one sitting, by a service built for the sitting's own user.
  function closeDueSitting(id: number): boolean {
    const row = getRow(id);
    return row !== undefined && closeIfDue(row).status === 'grading';
  }

  return {
    node,
    start,
    get,
    openPart,
    saveDraft,
    submitPart,
    spokenTurn,
    spokenFinish,
    saveNotes,
    begin,
    finish,
    closeDueSitting,
    gradeSitting,
  };
}

export type ExamSittingService = ReturnType<typeof createExamSittingService>;
