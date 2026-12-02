// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { readFormat } from '@/lib/exam/formats';
import { examFileProblems, type ExamFile } from '@/lib/levelExam/examFiles';
import type { BundledSetFile } from '@/lib/exam/teilSets';
import { overlapProblems } from '@/scripts/merge-exams';

const DIR = join(process.cwd(), 'data', 'exams');

function examFiles(): { folder: string; name: string; file: ExamFile }[] {
  const out: { folder: string; name: string; file: ExamFile }[] = [];
  for (const folder of readdirSync(DIR).sort()) {
    if (folder.startsWith('.') || !statSync(join(DIR, folder)).isDirectory()) continue;
    for (const name of readdirSync(join(DIR, folder)).filter((n) => n.endsWith('.json')).sort()) {
      out.push({ folder, name, file: JSON.parse(readFileSync(join(DIR, folder, name), 'utf8')) as ExamFile });
    }
  }
  return out;
}

// The practice starter sets of one format part, as bundled in data/teil-sets.
function practiceSets(formatId: string, partId: string): BundledSetFile['sets'] {
  try {
    return (JSON.parse(readFileSync(join(process.cwd(), 'data', 'teil-sets', formatId, `${partId}.json`), 'utf8')) as BundledSetFile).sets;
  } catch {
    return [];
  }
}

describe('bundled level exams', () => {
  it('has the telc B1 x1 exam', () => {
    expect(examFiles().map((e) => `${e.folder}/${e.name}`)).toContain('telc-b1/telc-b1__x1.json');
  });

  it('every exam file is valid against its format, and named after its folder and id', () => {
    for (const { folder, name, file } of examFiles()) {
      const format = readFormat(folder);
      expect(format, folder).not.toBeNull();
      expect(file.formatId, name).toBe(folder);
      expect(`${file.examId}.json`, name).toBe(name);
      expect(examFileProblems(file, format!, { bundled: true }), name).toEqual([]);
    }
  });

  // Section 7: exam material is new, not a near-copy of a practice set or the other exam of the format.
  it('shares no passage, transcript or situation with a practice set or another exam', () => {
    const all = examFiles();
    for (const { folder, file } of all) {
      for (const [partId, set] of Object.entries(file.parts)) {
        const others = [
          ...practiceSets(folder, partId),
          ...all.filter((o) => o.folder === folder && o.file.examId !== file.examId).map((o) => ({ id: o.file.examId, set: o.file.parts[partId] })),
        ].filter((o) => o.set);
        expect(overlapProblems(set, others), `${file.examId}/${partId}`).toEqual([]);
      }
    }
  });
});
