import { FORMAT_ID, readFormat, type ExamFormat } from '../exam/formats';
import { teilSetProblems, type TeilSetContent } from '../exam/teilSets';
import { audioContentProblems } from '../../scripts/audio-content-checks';

// One complete level exam: one Teil set per format part. Bundled files live at
// data/exams/<formatId>/<examId>.json; admin downloads and uploads use the same shape.
// S1: a spoken part is a TeilSetContent with taskType 'spoken', so one set type covers every part.
export interface ExamFile {
  examId: string;
  formatId: string;
  version: string;
  parts: Record<string, TeilSetContent>;
}

// B5: an exam's sets are teil_sets rows with this id, status 'reserved' and exam_id set.
export function examSetId(examId: string, partId: string): string {
  return `${examId}__${partId}`;
}

// Ids reach the database and file names; letters and digits only after the format id.
const examIdPattern = (formatId: string) => new RegExp(`^${formatId}__[a-z0-9]{1,40}$`);
const bundledIdPattern = (formatId: string) => new RegExp(`^${formatId}__x\\d+$`);

// Task 9: practice set ids must stay out of this shape (<formatId>__<exam>__<partId of that format>), or a later
// exam with that id would collide with the practice row when it loads.
export function isExamSetIdShape(id: string): boolean {
  const [formatId, exam, partId, ...rest] = id.split('__');
  if (rest.length > 0 || !partId || !FORMAT_ID.test(formatId) || !/^[a-z0-9]{1,40}$/.test(exam)) return false;
  return readFormat(formatId)?.parts.some((p) => p.id === partId) ?? false;
}

// One part's checks, shared by files, uploads and generation (Task 9: a generated exam must upload back).
export function examPartProblems(set: TeilSetContent, part: ExamFormat['parts'][number]): string[] {
  if (!set || typeof set !== 'object') return ['the set must be an object'];
  // A malformed set can make a validator throw; it is a problem, not a crash.
  try {
    const problems = teilSetProblems(set, part);
    if (problems.length > 0) return problems;
    if (set.taskType === 'matching' && typeof (set.content as { allowNone?: unknown }).allowNone !== 'boolean') return ['matching needs a boolean allowNone'];
    if (set.taskType === 'audio_questions') return audioContentProblems(set.content, { part, germanOnlyQuestions: true }).errors;
    return [];
  } catch {
    return ['the set is malformed'];
  }
}

// S1: the exam names its format, has exactly the format's parts (each missing or unknown part named),
// and every part passes the Teil set checks, plus the audio content checks for listening parts.
// `bundled` also requires the <formatId>__x<number> id of a bundled file.
export function examFileProblems(file: ExamFile, format: ExamFormat, opts: { bundled?: boolean } = {}): string[] {
  if (!file || typeof file !== 'object' || Array.isArray(file)) return ['the exam file must be an object'];
  const problems: string[] = [];
  if (file.formatId !== format.id) problems.push(`formatId ${String(file.formatId)} does not match the format ${format.id}`);
  if (typeof file.examId !== 'string' || !examIdPattern(format.id).test(file.examId)) {
    problems.push(`examId ${String(file.examId)} must look like ${format.id}__<letters and digits>`);
  } else if (opts.bundled && !bundledIdPattern(format.id).test(file.examId)) {
    problems.push(`examId ${file.examId}: bundled exams are named ${format.id}__x<number>`);
  }
  if (typeof file.version !== 'string' || !file.version.trim()) problems.push('version must be a non-empty string');
  const parts = file.parts;
  if (!parts || typeof parts !== 'object' || Array.isArray(parts)) return [...problems, 'parts must be an object of part id to set'];
  const known = new Set(format.parts.map((p) => p.id));
  for (const part of format.parts) {
    if (!(part.id in parts)) problems.push(`missing part ${part.id}`);
    else for (const p of examPartProblems(parts[part.id], part)) problems.push(`${part.id}: ${p}`);
  }
  for (const id of Object.keys(parts)) if (!known.has(id)) problems.push(`unknown part ${id}`);
  return problems;
}
