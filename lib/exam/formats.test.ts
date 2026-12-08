import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { formatProblems, readFormat, formatId, type ExamFormat } from './formats';

const base: ExamFormat = {
  id: 'telc-b1',
  track: 'telc',
  level: 'B1',
  name: 'telc Deutsch B1',
  sources: ['https://example.org'],
  blocks: [{ id: 'written', title: { en: 'Written', de: 'Schriftlich' }, minutes: 30, partIds: ['lesen-1'], passRatio: 0.6 }],
  parts: [
    { id: 'lesen-1', skill: 'reading', title: { en: 'Reading Part 1', de: 'Leseverstehen Teil 1' }, taskType: 'matching', items: 5, points: 25, minutes: 30, instructions: 'Lesen Sie …' },
  ],
};

describe('formatProblems', () => {
  it('accepts a consistent format', () => {
    expect(formatProblems(base)).toEqual([]);
  });

  it('names unknown parts, duplicate ids, bad numbers, unknown task types, and minute mismatches', () => {
    const broken: ExamFormat = {
      ...base,
      blocks: [{ ...base.blocks[0], partIds: ['lesen-1', 'lesen-9'], minutes: 60 }],
      parts: [base.parts[0], { ...base.parts[0], taskType: 'essay' as never, items: 0 }],
    };
    expect(formatProblems(broken)).toEqual([
      'part lesen-1: duplicate id',
      'part lesen-1: items must be a positive whole number',
      'part lesen-1: unknown task type essay',
      'block written: unknown part lesen-9',
    ]);
  });

  it('names a block whose minutes differ from its parts by more than 1', () => {
    expect(formatProblems({ ...base, blocks: [{ ...base.blocks[0], minutes: 45 }] })).toEqual([
      'block written: minutes 45 differ from its parts (30)',
    ]);
  });

  // Level exams (B3): Goethe B1–C1 written blocks pass per skill module.
  it('accepts passBy block or skill, and names anything else', () => {
    for (const passBy of ['block', 'skill'] as const) expect(formatProblems({ ...base, blocks: [{ ...base.blocks[0], passBy }] })).toEqual([]);
    expect(formatProblems({ ...base, blocks: [{ ...base.blocks[0], passBy: 'module' as never }] })).toEqual([
      "block written: passBy must be 'block' or 'skill'",
    ]);
  });

  // Level exams (S9): the oral block's preparation minutes; a written block has none.
  it('requires prepMinutes (a whole number ≥ 0) on an oral block and refuses it on a written one', () => {
    const oral = { ...base.blocks[0], id: 'oral' as const };
    expect(formatProblems({ ...base, blocks: [{ ...oral, prepMinutes: 0 }] })).toEqual([]);
    expect(formatProblems({ ...base, blocks: [{ ...oral, prepMinutes: 20 }] })).toEqual([]);
    expect(formatProblems({ ...base, blocks: [oral] })).toEqual(['block oral: prepMinutes must be a whole number of at least 0']);
    expect(formatProblems({ ...base, blocks: [{ ...oral, prepMinutes: -1 }] })).toEqual(['block oral: prepMinutes must be a whole number of at least 0']);
    expect(formatProblems({ ...base, blocks: [{ ...base.blocks[0], prepMinutes: 5 }] })).toEqual(['block written: only the oral block has prepMinutes']);
  });
});

describe('formatProblems for letter parts', () => {
  const crit = (id: string) => ({ id, name: { en: id, de: id }, descriptors: { A: 'x', D: 'y' }, points: { A: 10, D: 0 } });
  const letter = (over: Partial<ExamFormat['parts'][number]>): ExamFormat => ({
    ...base,
    blocks: [{ ...base.blocks[0], partIds: ['schreiben'], minutes: 30 }],
    parts: [{ id: 'schreiben', skill: 'writing', title: { en: 'W', de: 'S' }, taskType: 'letter', items: 2, points: 20, minutes: 30, instructions: 'Schreiben Sie …', ...over }],
  });

  it('requires every letter part to have a rubric, a word target and a choice count', () => {
    expect(formatProblems(letter({}))).toEqual([
      'part schreiben: a writing part needs a rubric',
      'part schreiben: wordTarget needs 0 < min < max',
      'part schreiben: choices must be 1 or 2',
    ]);
  });

  it('names a word target or choice count that is not a number', () => {
    expect(
      formatProblems(letter({ rubric: { criteria: [crit('a'), crit('b')] }, wordTarget: { min: '100', max: '150' } as never, choices: '1' as never }))
    ).toEqual(['part schreiben: wordTarget needs 0 < min < max', 'part schreiben: choices must be 1 or 2']);
  });

  it('accepts a complete letter part', () => {
    expect(formatProblems(letter({ rubric: { criteria: [crit('a'), crit('b')] }, wordTarget: { min: 100, max: 150 }, choices: 1 }))).toEqual([]);
  });

  it('names a broken rubric, a mismatched item count and maximum, a bad word target and choices', () => {
    expect(
      formatProblems(letter({ rubric: { criteria: [crit('a'), crit('a'), crit('b')] }, wordTarget: { min: 150, max: 100 }, choices: 3 as never }))
    ).toEqual([
      'part schreiben: criterion a: duplicate id',
      "part schreiben: items must equal the rubric's 3 criteria",
      "part schreiben: the rubric's maximum 30 must equal the part's points 20",
      'part schreiben: wordTarget needs 0 < min < max',
      'part schreiben: choices must be 1 or 2',
    ]);
  });

  it('asks for the missing pieces of a partly filled letter part', () => {
    expect(formatProblems(letter({ choices: 1 }))).toEqual(['part schreiben: a writing part needs a rubric', 'part schreiben: wordTarget needs 0 < min < max']);
  });

  it('skips cloze parts, which carry no rubric', () => {
    expect(formatProblems(letter({ taskType: 'cloze', items: 5, points: 5, choices: undefined }))).toEqual([]);
  });
});

describe('readFormat', () => {
  it('reads a known format and builds ids', () => {
    expect(formatId('telc', 'B1')).toBe('telc-b1');
    expect(readFormat('telc-b1')?.id).toBe('telc-b1');
  });

  it('returns null for unknown ids and path traversal', () => {
    expect(readFormat('telc-c2')).toBeNull();
    expect(readFormat('../../package')).toBeNull();
    expect(readFormat('../exam-formats/telc-b1')).toBeNull();
    expect(readFormat('telc-b1.json')).toBeNull();
    expect(readFormat('')).toBeNull();
  });

  it('opts its file access out of Turbopack tracing', () => {
    const source = readFileSync(join(process.cwd(), 'lib/exam/formats.ts'), 'utf8');
    expect(source).toContain('/*turbopackIgnore: true*/ process.cwd()');
    expect(source).toContain('readdirSync(/*turbopackIgnore: true*/');
    expect(source).toContain('readFileSync(/*turbopackIgnore: true*/');
  });
});

describe('formatProblems for spoken parts', () => {
  const crit = (id: string) => ({ id, name: { en: id, de: id }, descriptors: { A: 'x', D: 'y' }, points: { A: 10, D: 0 } });
  const spoken = (over: Partial<ExamFormat['parts'][number]>): ExamFormat => ({
    ...base,
    blocks: [{ ...base.blocks[0], partIds: ['sprechen'], minutes: 3 }],
    parts: [{ id: 'sprechen', skill: 'speaking', title: { en: 'S', de: 'S' }, taskType: 'spoken', items: 2, points: 20, minutes: 3, instructions: 'Sprechen Sie …', ...over }],
  });
  it('requires a rubric on a spoken part', () => {
    expect(formatProblems(spoken({}))).toEqual(['part sprechen: a spoken part needs a rubric']);
  });
  it('checks the rubric', () => {
    expect(formatProblems(spoken({ rubric: { criteria: [crit('a'), crit('b')] } }))).toEqual([]);
    expect(formatProblems(spoken({ rubric: { criteria: [crit('a')] } }))).toEqual([
      "part sprechen: items must equal the rubric's 1 criteria",
      "part sprechen: the rubric's maximum 10 must equal the part's points 20",
    ]);
    expect(formatProblems(spoken({ rubric: { criteria: [crit('a'), crit('b')] }, wordTarget: { min: 1, max: 2 }, choices: 1 }))).toEqual([
      'part sprechen: a spoken part has no wordTarget',
      'part sprechen: a spoken part has no choices',
    ]);
  });
});
