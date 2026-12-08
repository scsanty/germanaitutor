// Merges per-part exam drafts into bundled level exam files and validates them (preflight I15).
// Input:  <workDir>/<formatId>/<examId>/<partId>.json, each one TeilSetContent
// Output: <dataRoot>/exams/<formatId>/<examId>.json {examId, formatId, version, parts}
//         (dataRoot defaults to ./data, or $TEIL_DATA_ROOT, or --data-root)
// Run: npx tsx scripts/merge-exams.ts <workDir> [--format <formatId>] [--check-only] [--data-root <dir>]
//
// Every exam passes examFileProblems (each part present, the Teil set checks, the audio content checks).
// Exam material must be new (Section 7): a passage, transcript, letter situation or spoken sheet that
// overlaps a practice set of the same part, or another exam of the format, is refused. Overlap means the
// same first 80 normalised characters, or a word-trigram Jaccard similarity of 0.5 or more. Wording the
// practice sets themselves repeat (fixed format text such as the telc "Kontaktaufnahme" situation) is
// not compared. Audio warnings (TTS hazards, English words) and English words in letters are printed.
// An exam file's "version" goes up by one whenever its parts differ from the file on disk, so installs
// that loaded the older file reload it. Never hand-edit merged exam files.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { ExamFormat } from '../lib/exam/formats';
import type { BundledSetFile, TeilSetContent } from '../lib/exam/teilSets';
import type { LetterContent } from '../lib/tasks/letter';
import { examFileProblems, type ExamFile } from '../lib/levelExam/examFiles';
import { audioContentProblems, englishWords, MARKER_TEXT } from './audio-content-checks';

export interface MergeExamsOptions {
  workDir: string;
  dataRoot?: string;
  format?: string;
  checkOnly?: boolean;
}

type Other = { id: string; set: TeilSetContent };

const normalize = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// The texts of a set that must be new, by kind. Transcripts lose their filter, speaker tags and marker lines.
export function examTexts(set: TeilSetContent): { kind: string; text: string }[] {
  const c = (set?.content ?? {}) as unknown as Record<string, unknown>;
  const out: { kind: string; text: string }[] = [];
  const add = (kind: string, text: unknown) => {
    if (typeof text === 'string' && normalize(text)) out.push({ kind, text: normalize(text) });
  };
  switch (set?.taskType) {
    case 'passage_questions':
      add('passage', c.passage);
      break;
    case 'audio_questions':
      if (typeof c.transcript === 'string') {
        const spoken = c.transcript
          .split('\n')
          .filter((l) => !l.trim().startsWith('@'))
          .map((l) => l.replace(/^\s*\[[^\]]*\]\s*/, ''))
          .filter((l) => !MARKER_TEXT.test(l.trim()));
        add('transcript', spoken.join(' '));
      }
      break;
    case 'cloze':
      add('text', typeof c.text === 'string' ? c.text.replace(/\{\{\d+\}\}/g, ' ') : null);
      break;
    case 'matching':
      add('items', Array.isArray(c.items) ? c.items.join(' ') : null);
      add('targets', Array.isArray(c.targets) ? c.targets.join(' ') : null);
      break;
    case 'letter':
      for (const t of (c as unknown as LetterContent).tasks ?? []) add('situation', t?.situation);
      break;
    case 'spoken': {
      const s = c as { situation?: unknown; materials?: { title?: string; points?: string[] }[]; partner?: { profile?: unknown } };
      add('situation', s.situation);
      add('materials', Array.isArray(s.materials) ? s.materials.map((m) => [m?.title, ...(m?.points ?? [])].join(' ')).join(' ') : null);
      add('partner', s.partner?.profile);
      break;
    }
  }
  return out;
}

function trigrams(text: string): Set<string> {
  const w = text.split(' ');
  const out = new Set<string>();
  for (let i = 0; i + 2 < w.length; i++) out.add(`${w[i]} ${w[i + 1]} ${w[i + 2]}`);
  return out;
}

export function overlaps(a: string, b: string): boolean {
  if (a.slice(0, 80) === b.slice(0, 80)) return true;
  const ta = trigrams(a);
  const tb = trigrams(b);
  if (ta.size === 0 || tb.size === 0) return false;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared += 1;
  return shared / (ta.size + tb.size - shared) >= 0.5;
}

// One line per text kind of `set` that overlaps one of `others` ("passage overlaps <id>").
// A kind on which two of the others already overlap each other is fixed format wording and is skipped.
export function overlapProblems(set: TeilSetContent, others: Other[]): string[] {
  const theirs = others.map((o) => ({ id: o.id, texts: examTexts(o.set) }));
  const fixed = new Set<string>();
  for (let i = 0; i < theirs.length; i++) {
    for (let j = i + 1; j < theirs.length; j++) {
      for (const a of theirs[i].texts) if (theirs[j].texts.some((b) => b.kind === a.kind && overlaps(a.text, b.text))) fixed.add(a.kind);
    }
  }
  const problems: string[] = [];
  for (const mine of examTexts(set)) {
    if (fixed.has(mine.kind)) continue;
    const hit = theirs.find((o) => o.texts.some((t) => t.kind === mine.kind && overlaps(mine.text, t.text)));
    const line = hit && `${mine.kind} overlaps ${hit.id}`;
    if (line && !problems.includes(line)) problems.push(line);
  }
  return problems;
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(v);
}

const listDirs = (dir: string) =>
  existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.')).map((d) => d.name).sort() : [];
const listJson = (dir: string) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json') && !f.startsWith('.')).sort() : []);

// The practice sets of one part, as bundled in <dataRoot>/teil-sets.
function practiceSets(dataRoot: string, formatId: string, partId: string): Other[] {
  const path = join(dataRoot, 'teil-sets', formatId, `${partId}.json`);
  if (!existsSync(path)) return [];
  try {
    return readJson<BundledSetFile>(path).sets ?? [];
  } catch {
    return [];
  }
}

// Printed for the reviewer: audio warnings (TTS hazards, English words) and English words in letter tasks.
function warningsFor(file: ExamFile, format: ExamFormat): string[] {
  const out: string[] = [];
  for (const part of format.parts) {
    const set = file.parts[part.id];
    if (set?.taskType === 'audio_questions') {
      for (const w of audioContentProblems(set.content, { part, germanOnlyQuestions: true }).warnings) out.push(`${part.id}: ${w}`);
    }
    if (set?.taskType === 'letter') {
      ((set.content as LetterContent).tasks ?? []).forEach((t, i) => {
        const en = englishWords([t.situation, ...t.leitpunkte].join(' '));
        if (en.length > 0) out.push(`${part.id}: task ${i + 1}: English word(s) ${en.join(', ')}; exam content is German-only`);
      });
    }
  }
  return out;
}

export function mergeExams(opts: MergeExamsOptions): { ok: boolean; lines: string[] } {
  const dataRoot = resolve(opts.dataRoot ?? process.env.TEIL_DATA_ROOT ?? 'data');
  const lines: string[] = [];
  let ok = true;
  if (!existsSync(opts.workDir)) return { ok: false, lines: [`work folder not found: ${opts.workDir}`] };
  const formatIds = listDirs(opts.workDir).filter((f) => !opts.format || f === opts.format);
  if (formatIds.length === 0) return { ok: false, lines: ['no format folders found in the work folder'] };

  for (const formatId of formatIds) {
    const formatPath = join(dataRoot, 'exam-formats', `${formatId}.json`);
    if (!existsSync(formatPath)) {
      ok = false;
      lines.push(`${formatId}: no such exam format`);
      continue;
    }
    const format = readJson<ExamFormat>(formatPath);
    const outDir = join(dataRoot, 'exams', formatId);
    // Bundled exams of the format, replaced by the incoming drafts of the same id.
    const exams = new Map<string, { file: ExamFile; incoming: boolean }>();
    for (const f of listJson(outDir)) {
      try {
        const file = readJson<ExamFile>(join(outDir, f));
        exams.set(file.examId, { file, incoming: false });
      } catch {
        // an unreadable bundled file is replaced or reported by the exams test
      }
    }
    for (const examId of listDirs(join(opts.workDir, formatId))) {
      const parts: Record<string, TeilSetContent> = {};
      for (const f of listJson(join(opts.workDir, formatId, examId))) {
        try {
          parts[f.replace(/\.json$/, '')] = readJson<TeilSetContent>(join(opts.workDir, formatId, examId, f));
        } catch {
          ok = false;
          lines.push(`${examId}: ${f} is not valid JSON`);
        }
      }
      exams.set(examId, { file: { examId, formatId, version: exams.get(examId)?.file.version ?? '1', parts }, incoming: true });
    }

    for (const [examId, { file, incoming }] of exams) {
      if (!incoming) continue;
      const problems = examFileProblems(file, format, { bundled: true });
      for (const part of format.parts) {
        const set = file.parts[part.id];
        if (!set) continue;
        const others: Other[] = [
          ...practiceSets(dataRoot, formatId, part.id),
          ...[...exams.values()].filter((e) => e.file.examId !== examId && e.file.parts?.[part.id]).map((e) => ({ id: e.file.examId, set: e.file.parts[part.id] })),
        ];
        for (const p of overlapProblems(set, others)) problems.push(`${part.id}: ${p}`);
      }
      const warnings = warningsFor(file, format);
      if (warnings.length > 0) lines.push(`${examId}: ${warnings.length} warning(s)`, ...warnings.map((w) => `  warning: ${w}`));
      if (problems.length > 0) {
        ok = false;
        lines.push(`${examId}: ${problems.length} problem(s)`, ...problems.map((p) => `  ${p}`));
        continue;
      }
      const outPath = join(outDir, `${examId}.json`);
      const existing = existsSync(outPath) ? readJson<ExamFile>(outPath) : null;
      const ordered = Object.fromEntries(format.parts.map((p) => [p.id, file.parts[p.id]]));
      const changed = !existing || canonical(existing.parts) !== canonical(ordered);
      let version = existing?.version ?? '1';
      if (existing && changed) {
        if (!/^\d+$/.test(existing.version)) {
          ok = false;
          lines.push(`${examId}: the bundled version "${existing.version}" is not a whole number; cannot bump it`);
          continue;
        }
        version = String(Number(existing.version) + 1);
      }
      if (!opts.checkOnly && changed) {
        mkdirSync(outDir, { recursive: true });
        writeFileSync(outPath, JSON.stringify({ examId, formatId, version, parts: ordered }, null, 2) + '\n');
      }
      const note = !changed ? `, unchanged (version ${version})` : existing ? `, version ${existing.version} -> ${version}` : `, version ${version}`;
      lines.push(`${examId}: ${format.parts.length} parts OK${note}`);
    }
  }
  return { ok, lines };
}

function main() {
  const args = process.argv.slice(2);
  const flag = (name: string) => {
    const i = args.indexOf(name);
    if (i < 0) return undefined;
    const v = args[i + 1];
    args.splice(i, 2);
    return v;
  };
  const format = flag('--format');
  const dataRoot = flag('--data-root');
  const ci = args.indexOf('--check-only');
  if (ci >= 0) args.splice(ci, 1);
  const workDir = args[0];
  if (!workDir) {
    console.error('Usage: npx tsx scripts/merge-exams.ts <workDir> [--format <formatId>] [--check-only] [--data-root <dir>]');
    process.exit(2);
  }
  const result = mergeExams({ workDir, format, dataRoot, checkOnly: ci >= 0 });
  console.log(result.lines.join('\n'));
  if (!result.ok) process.exit(1);
}

if (process.argv[1] && /merge-exams\.ts$/.test(process.argv[1])) main();
