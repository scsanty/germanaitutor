import type Database from 'better-sqlite3';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { randomSuffix } from '../curriculum-admin/randomId';
import { FORMAT_ID, readFormat, type ExamFormat, type ExamPart } from '../exam/formats';
import { buildTeilSetPrompt, parseTeilSetReply, type TeilSetContent } from '../exam/teilSets';
import { examFileProblems, examPartProblems, examSetId, type ExamFile } from '../levelExam/examFiles';
import { isSetTaskType } from '../tasks/taskTypes';
import type { ErrorCode } from '../tutoring/errorCodes';
import { generateFor, type AiRequest, type AiResult } from './aiService';
import { createAudioService } from './audioService';
import { createNotificationService, type NotificationService } from './notificationService';

export type ExamContentErrorKind = 'not_found' | 'bad_request' | 'generation_failed';
const CODE_FOR: Record<ExamContentErrorKind, ErrorCode> = { not_found: 'not_found', bad_request: 'bad_request', generation_failed: 'exam_generation_failed' };

export class ExamContentError extends Error {
  readonly code: ErrorCode;
  constructor(
    message: string,
    readonly kind: ExamContentErrorKind
  ) {
    super(message);
    this.code = CODE_FOR[kind];
  }
}

export interface ExamContentDeps {
  // The signed-in user, whose AI key generates an exam. Shared-content work with no user (loading the bundled exams at
  // startup) uses createExamContent, which cannot generate (Task 7).
  userId: string;
  generate?: (request: AiRequest) => Promise<AiResult>;
  now?: () => Date;
  // The bundled exams folder; tests point it at a fixture.
  examsDir?: string;
  notify?: Pick<NotificationService, 'info'>;
}

export type ExamKind = 'reserved' | 'generated';
export type ExamReviewStatus = 'approved' | 'unreviewed' | 'rejected';
export type ExamSource = 'bundled' | 'uploaded' | 'generated';

export interface ExamSummary {
  id: string;
  formatId: string;
  kind: ExamKind;
  reviewStatus: ExamReviewStatus;
  version: string;
  source: ExamSource;
  createdAt: string;
  partIds: string[];
  // S2: the admin page warns that a replacement changes what these sittings' reviews show.
  sittings: number;
}

interface ExamRow {
  id: string;
  format_id: string;
  kind: ExamKind;
  review_status: ExamReviewStatus;
  version: string;
  source: ExamSource;
  created_at: string;
}

// S12: telc B1 has 12 parts; three AI calls at a time keeps the wait short without flooding the provider.
const GENERATION_CONCURRENCY = 3;
const REVIEW_STATUSES = new Set<ExamReviewStatus>(['approved', 'unreviewed', 'rejected']);

// The folder is built at runtime, so Turbopack can't scope it; the file calls opt out (same as teilSetService).
const defaultExamsDir = () => join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'exams');

// A hand-edited install must fail loudly, naming the file, before anything is written.
function readExamFile(dir: string, formatDir: string, file: string): ExamFile {
  const name = `${formatDir}/${file}`;
  let exam: ExamFile;
  try {
    exam = JSON.parse(readFileSync(/*turbopackIgnore: true*/ join(dir, formatDir, file), 'utf8')) as ExamFile;
  } catch {
    throw new Error(`Invalid level exam ${name}: not valid JSON`);
  }
  const format = readFormat(formatDir);
  const problems = format ? examFileProblems(exam, format, { bundled: true }) : [`no exam format ${formatDir}`];
  if (exam && `${exam.examId}.json` !== file) problems.push(`examId ${String(exam.examId)} does not match the file name`);
  if (problems.length > 0) throw new Error(`Invalid level exam ${name}:\n${problems.join('\n')}`);
  return exam;
}

// Task 9: a replacement always moves the version forward; a higher version in the file is kept.
function nextVersion(current: string, uploaded: string): string {
  const n = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v.trim()) : 0);
  return String(Math.max(n(current) + 1, n(uploaded)));
}

// Runs `task` over `items` with at most `limit` running at once; results keep the input order.
async function mapLimit<T, R>(items: T[], limit: number, task: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await task(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

export function createExamContentService(db: Database.Database, deps: ExamContentDeps) {
  return buildExamContentService(db, deps);
}

// Task 7: the shared exams alone, with no user: loading, listing, review and file import/export. No AI generation.
export function createExamContent(db: Database.Database, deps: Omit<ExamContentDeps, 'userId'> = {}) {
  const { generateExam: _needsAKey, ...content } = buildExamContentService(db, { ...deps, userId: null });
  return content;
}

function buildExamContentService(db: Database.Database, deps: Omit<ExamContentDeps, 'userId'> & { userId: string | null }) {
  const generate = deps.generate ?? ((request: AiRequest) => generateFor(db, deps.userId, request));
  const now = () => (deps.now ?? (() => new Date()))().toISOString();
  const examsDir = deps.examsDir ?? defaultExamsDir();
  // B6: listening sets queue their transcript, or the audio route has no job and the part never plays.
  const audio = createAudioService(db);

  const getExam = (id: string) => db.prepare('SELECT * FROM exams WHERE id = ?').get(id) as ExamRow | undefined;
  function requireExam(id: string): ExamRow {
    const row = getExam(id);
    if (!row) throw new ExamContentError(`Exam not found: ${id}`, 'not_found');
    return row;
  }

  // Writes the exam's sets: status 'reserved' (B5) with exam_id set, ids <examId>__<partId>.
  // A row of that id that belongs to something else is never taken over; the write fails instead.
  function writeSets(file: ExamFile, at: string): void {
    const upsert = db.prepare(
      `INSERT INTO teil_sets (id, format_id, part_id, status, content, created_at, exam_id) VALUES (?, ?, ?, 'reserved', ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET content = excluded.content, status = 'reserved'
       WHERE teil_sets.exam_id = excluded.exam_id AND teil_sets.format_id = excluded.format_id AND teil_sets.part_id = excluded.part_id`
    );
    for (const [partId, set] of Object.entries(file.parts)) {
      const id = examSetId(file.examId, partId);
      if (upsert.run(id, file.formatId, partId, JSON.stringify(set), at, file.examId).changes === 0) {
        throw new ExamContentError(`Set id ${id} is already used by another set`, 'bad_request');
      }
      audio.enqueueFromContent(set.taskType, set.content);
    }
  }

  function loadBundled(): void {
    if (!existsSync(/*turbopackIgnore: true*/ examsDir)) return;
    const files: ExamFile[] = [];
    for (const formatDir of readdirSync(/*turbopackIgnore: true*/ examsDir).sort()) {
      // Skips dotfiles too (macOS writes ._* companions on non-Apple volumes).
      if (formatDir.startsWith('.') || !statSync(/*turbopackIgnore: true*/ join(examsDir, formatDir)).isDirectory()) continue;
      for (const file of readdirSync(/*turbopackIgnore: true*/ join(examsDir, formatDir)).sort()) {
        if (file.endsWith('.json') && !file.startsWith('.')) files.push(readExamFile(examsDir, formatDir, file));
      }
    }
    // S2: a missing exam is inserted as reserved and approved; a bundled one is refreshed when the file's
    // version changes (once no sitting uses it); an uploaded replacement is never overwritten.
    const insert = db.prepare(
      "INSERT INTO exams (id, format_id, kind, review_status, version, source, created_at) VALUES (?, ?, 'reserved', 'approved', ?, 'bundled', ?)"
    );
    const bump = db.prepare('UPDATE exams SET version = ? WHERE id = ?');
    const setCount = db.prepare("SELECT COUNT(*) AS n FROM teil_sets WHERE exam_id = ? AND status = 'reserved'");
    // Final review Minor 6: drafts and keys must stay on the content a sitting started with, so a new version waits
    // while a sitting on the exam is open or grading, and is applied by the next load (startup) after that.
    const inUse = db.prepare("SELECT 1 FROM exam_sittings WHERE exam_id = ? AND status IN ('preparing','in_progress','grading') LIMIT 1");
    db.transaction(() => {
      for (const file of files) {
        const existing = getExam(file.examId);
        // Same version: skipped, unless its sets went missing (exams and teil_sets.exam_id have no FK between them).
        const complete = () => (setCount.get(file.examId) as { n: number }).n === Object.keys(file.parts).length;
        if (existing && (existing.source !== 'bundled' || (existing.version === file.version && complete()))) continue;
        if (existing && existing.version !== file.version && inUse.get(file.examId)) continue;
        const at = now();
        if (existing) bump.run(file.version, file.examId);
        else insert.run(file.examId, file.formatId, file.version, at);
        writeSets(file, at);
      }
    })();
  }

  // One part's set from the AI, retried once (S12); null when both replies fail.
  async function generatePart(part: ExamPart, format: ExamFormat): Promise<TeilSetContent | null> {
    if (!isSetTaskType(part.taskType)) return null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const reply = await generate(buildTeilSetPrompt(part, format.level)).catch(() => null);
      const set = reply?.ok ? parseTeilSetReply(reply.text, part) : null;
      // Task 9: the same checks as an exam file (allowNone, listening content), so a download uploads back.
      if (set && examPartProblems(set, part).length === 0) return set;
    }
    return null;
  }

  // Spec (Exam selection): one AI call per part, German-only, in the part's format. B5: stored as a
  // generated, unreviewed exam whose sets are reserved. S12: nothing is written unless every part succeeds.
  async function generateExam(formatId: string): Promise<string> {
    const format = FORMAT_ID.test(formatId) ? readFormat(formatId) : null;
    if (!format) throw new ExamContentError(`Unknown exam format: ${formatId}`, 'not_found');
    const sets = await mapLimit(format.parts, GENERATION_CONCURRENCY, (part) => generatePart(part, format));
    const failed = format.parts.filter((_, i) => !sets[i]).map((p) => p.id);
    if (failed.length > 0) throw new ExamContentError(`Could not generate an exam for ${formatId}: ${failed.join(', ')} failed`, 'generation_failed');
    const examId = `${formatId}__g${randomSuffix(8)}`;
    const file: ExamFile = { examId, formatId, version: '1', parts: Object.fromEntries(format.parts.map((p, i) => [p.id, sets[i]!])) };
    db.transaction(() => {
      const at = now();
      db.prepare(
        "INSERT INTO exams (id, format_id, kind, review_status, version, source, created_at) VALUES (?, ?, 'generated', 'unreviewed', '1', 'generated', ?)"
      ).run(examId, formatId, at);
      writeSets(file, at);
    })();
    void (deps.notify ?? createNotificationService(db)).info('pool_items', 'New exam to review', '1 new item to review');
    return examId;
  }

  function list(formatId: string): ExamSummary[] {
    const rows = db.prepare('SELECT * FROM exams WHERE format_id = ? ORDER BY kind DESC, id').all(formatId) as ExamRow[];
    const parts = db.prepare('SELECT part_id FROM teil_sets WHERE exam_id = ? ORDER BY part_id');
    const sittings = db.prepare('SELECT COUNT(*) AS n FROM exam_sittings WHERE exam_id = ?');
    return rows.map((r) => ({
      id: r.id,
      formatId: r.format_id,
      kind: r.kind,
      reviewStatus: r.review_status,
      version: r.version,
      source: r.source,
      createdAt: r.created_at,
      partIds: (parts.all(r.id) as { part_id: string }[]).map((p) => p.part_id),
      sittings: (sittings.get(r.id) as { n: number }).n,
    }));
  }

  // B5: the review lives on the exam only; its sets stay reserved whatever the review says.
  function setReview(id: string, status: string): void {
    if (!REVIEW_STATUSES.has(status as ExamReviewStatus)) throw new ExamContentError(`An exam can be approved, unreviewed or rejected, not ${status}`, 'bad_request');
    requireExam(id);
    db.prepare('UPDATE exams SET review_status = ? WHERE id = ?').run(status, id);
  }

  // Download: the exam in the bundled file shape, one set per part.
  function exportExam(id: string): ExamFile {
    const exam = requireExam(id);
    const rows = db.prepare('SELECT part_id, content FROM teil_sets WHERE exam_id = ? ORDER BY part_id').all(id) as { part_id: string; content: string }[];
    const byPart = new Map(rows.map((r) => [r.part_id, JSON.parse(r.content) as TeilSetContent]));
    // In the format's part order, so a download reads like the exam.
    const order = readFormat(exam.format_id)?.parts.map((p) => p.id) ?? [];
    const partIds = [...order.filter((p) => byPart.has(p)), ...[...byPart.keys()].filter((p) => !order.includes(p))];
    return { examId: exam.id, formatId: exam.format_id, version: exam.version, parts: Object.fromEntries(partIds.map((p) => [p, byPart.get(p)!])) };
  }

  // Replace a whole exam (or add a generated-style one). Every part is checked first; one problem rejects the upload and nothing
  // changes. S2: the exam becomes source 'uploaded', so a newer bundled file never overwrites it.
  function uploadExam(file: ExamFile): { examId: string; created: boolean } {
    if (!file || typeof file !== 'object') throw new ExamContentError('The upload must be an exam file', 'bad_request');
    const format = typeof file.formatId === 'string' && FORMAT_ID.test(file.formatId) ? readFormat(file.formatId) : null;
    if (!format) throw new ExamContentError(`Unknown exam format: ${String(file.formatId)}`, 'bad_request');
    const problems = examFileProblems(file, format);
    if (problems.length > 0) throw new ExamContentError(problems.join('; '), 'bad_request');
    const existing = getExam(file.examId);
    if (existing && existing.format_id !== file.formatId) throw new ExamContentError(`${file.examId} belongs to ${existing.format_id}`, 'bad_request');
    // Task 9: replace-only for reserved exams; a new reserved id would add a third reserved exam to the format.
    const kind: ExamKind = /__g[a-z0-9]+$/.test(file.examId) ? 'generated' : 'reserved';
    if (!existing && kind === 'reserved') {
      throw new ExamContentError(`${file.examId} is not an exam of ${file.formatId}: an upload can only replace an existing reserved exam`, 'bad_request');
    }
    db.transaction(() => {
      const at = now();
      if (existing) db.prepare("UPDATE exams SET version = ?, source = 'uploaded' WHERE id = ?").run(nextVersion(existing.version, file.version), file.examId);
      else {
        // An admin's new generated-style exam is ready to use.
        db.prepare("INSERT INTO exams (id, format_id, kind, review_status, version, source, created_at) VALUES (?, ?, ?, 'approved', ?, 'uploaded', ?)").run(
          file.examId,
          file.formatId,
          kind,
          file.version,
          at
        );
      }
      writeSets(file, at);
    })();
    return { examId: file.examId, created: !existing };
  }

  return { loadBundled, generateExam, list, setReview, exportExam, uploadExam };
}
