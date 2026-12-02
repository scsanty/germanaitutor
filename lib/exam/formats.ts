import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CefrLevel, Track } from '../types';
import type { LocalizedText } from '../i18n/localizedText';
import { rubricMaxPoints, rubricProblems, type WritingRubric } from '../writing/rubric';

export type TaskTypeId = 'passage_questions' | 'matching' | 'cloze' | 'audio_questions' | 'letter' | 'spoken';
const TASK_TYPES: TaskTypeId[] = ['passage_questions', 'matching', 'cloze', 'audio_questions', 'letter', 'spoken'];

// Types that have a runner. (A letter or spoken part also needs its rubric to be graded.)
export const RUNTIME_TASK_TYPES = new Set<TaskTypeId>(['passage_questions', 'matching', 'cloze', 'audio_questions', 'letter', 'spoken']);

export interface ExamPart {
  id: string;
  skill: 'reading' | 'sprachbausteine' | 'listening' | 'writing' | 'speaking';
  title: LocalizedText;
  taskType: TaskTypeId;
  items: number;
  points: number;
  minutes: number;
  instructions: string;
  replays?: number;
  // Writing (letter) and speaking (spoken) parts.
  rubric?: WritingRubric;
  wordTarget?: { min: number; max: number };
  choices?: 1 | 2;
}

export interface ExamBlock {
  id: 'written' | 'oral';
  title: LocalizedText;
  minutes: number;
  partIds: string[];
  passRatio: number;
  // 'skill': every skill module must reach passRatio on its own (Goethe B1–C1 written). Default 'block'.
  passBy?: 'block' | 'skill';
  // Oral blocks only (S9): the preparation minutes before the speaking parts; 0 starts them directly.
  prepMinutes?: number;
}

export interface ExamFormat {
  id: string;
  track: Track;
  level: CefrLevel;
  name: string;
  sources: string[];
  blocks: ExamBlock[];
  parts: ExamPart[];
}

// The path is built at runtime, so Turbopack can't scope it and would trace the whole project;
// the file calls below opt out (same as deckService).
const DIR = () => join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'exam-formats');

// Format ids can arrive from request bodies; only these shapes ever reach the filesystem.
export const FORMAT_ID = /^(generic|goethe|telc)-(a1|a2|b1|b2|c1)$/;

export function formatId(track: Track, level: CefrLevel): string {
  return `${track}-${level.toLowerCase()}`;
}

export function readFormat(id: string): ExamFormat | null {
  if (!FORMAT_ID.test(id)) return null;
  const path = join(DIR(), `${id}.json`);
  return existsSync(path) ? (JSON.parse(readFileSync(/*turbopackIgnore: true*/ path, 'utf8')) as ExamFormat) : null;
}

export function listFormats(): ExamFormat[] {
  const dir = DIR();
  return readdirSync(/*turbopackIgnore: true*/ dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => JSON.parse(readFileSync(/*turbopackIgnore: true*/ join(dir, f), 'utf8')) as ExamFormat);
}

const positiveInt = (n: unknown) => typeof n === 'number' && Number.isInteger(n) && n > 0;

// A letter part needs a rubric, a word target and a choice count; the rubric's criteria are the part's items,
// and its maximum is the part's points.
function letterPartProblems(part: ExamPart): string[] {
  const problems: string[] = [];
  if (!part.rubric) problems.push(`part ${part.id}: a writing part needs a rubric`);
  else {
    for (const p of rubricProblems(part.rubric)) problems.push(`part ${part.id}: ${p}`);
    if (part.items !== part.rubric.criteria.length) problems.push(`part ${part.id}: items must equal the rubric's ${part.rubric.criteria.length} criteria`);
    if (rubricMaxPoints(part.rubric) !== part.points) problems.push(`part ${part.id}: the rubric's maximum ${rubricMaxPoints(part.rubric)} must equal the part's points ${part.points}`);
  }
  const t = part.wordTarget;
  const isNum = (n: unknown) => typeof n === 'number' && Number.isFinite(n);
  if (!t || !isNum(t.min) || !isNum(t.max) || !(t.min > 0 && t.max > t.min)) problems.push(`part ${part.id}: wordTarget needs 0 < min < max`);
  if (part.choices !== 1 && part.choices !== 2) problems.push(`part ${part.id}: choices must be 1 or 2`);
  return problems;
}

// A spoken part needs a rubric (the oral criteria), which follows the letter rules, without a word target or choices.
function spokenPartProblems(part: ExamPart): string[] {
  const problems: string[] = [];
  if (!part.rubric) problems.push(`part ${part.id}: a spoken part needs a rubric`);
  else {
    for (const p of rubricProblems(part.rubric)) problems.push(`part ${part.id}: ${p}`);
    if (part.items !== part.rubric.criteria.length) problems.push(`part ${part.id}: items must equal the rubric's ${part.rubric.criteria.length} criteria`);
    if (rubricMaxPoints(part.rubric) !== part.points) problems.push(`part ${part.id}: the rubric's maximum ${rubricMaxPoints(part.rubric)} must equal the part's points ${part.points}`);
  }
  if (part.wordTarget !== undefined) problems.push(`part ${part.id}: a spoken part has no wordTarget`);
  if (part.choices !== undefined) problems.push(`part ${part.id}: a spoken part has no choices`);
  return problems;
}

export function formatProblems(format: ExamFormat): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  const byId = new Map<string, ExamPart>();
  for (const part of format.parts) {
    if (seen.has(part.id)) problems.push(`part ${part.id}: duplicate id`);
    seen.add(part.id);
    byId.set(part.id, part);
    if (!positiveInt(part.items)) problems.push(`part ${part.id}: items must be a positive whole number`);
    if (!(part.points > 0)) problems.push(`part ${part.id}: points must be positive`);
    if (!(part.minutes > 0)) problems.push(`part ${part.id}: minutes must be positive`);
    if (!TASK_TYPES.includes(part.taskType)) problems.push(`part ${part.id}: unknown task type ${part.taskType}`);
    if (part.taskType === 'letter') problems.push(...letterPartProblems(part));
    if (part.taskType === 'spoken') problems.push(...spokenPartProblems(part));
  }
  for (const block of format.blocks) {
    if (block.passBy !== undefined && block.passBy !== 'block' && block.passBy !== 'skill') {
      problems.push(`block ${block.id}: passBy must be 'block' or 'skill'`);
    }
    if (block.id === 'oral' && !(typeof block.prepMinutes === 'number' && Number.isInteger(block.prepMinutes) && block.prepMinutes >= 0)) {
      problems.push(`block ${block.id}: prepMinutes must be a whole number of at least 0`);
    }
    if (block.id !== 'oral' && block.prepMinutes !== undefined) problems.push(`block ${block.id}: only the oral block has prepMinutes`);
    const missing = block.partIds.filter((id) => !byId.has(id));
    for (const id of missing) problems.push(`block ${block.id}: unknown part ${id}`);
    if (missing.length === 0) {
      const sum = block.partIds.reduce((s, id) => s + byId.get(id)!.minutes, 0);
      if (Math.abs(sum - block.minutes) > 1) problems.push(`block ${block.id}: minutes ${block.minutes} differ from its parts (${sum})`);
    }
  }
  return problems;
}
