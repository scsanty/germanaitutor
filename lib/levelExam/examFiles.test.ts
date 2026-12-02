// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readFormat } from '../exam/formats';
import { examFileProblems, examSetId, type ExamFile } from './examFiles';

const format = readFormat('telc-b1')!;
const x1 = (): ExamFile => JSON.parse(readFileSync(join(process.cwd(), 'data', 'exams', 'telc-b1', 'telc-b1__x1.json'), 'utf8'));

describe('examFileProblems', () => {
  it('accepts the bundled telc B1 x1 exam', () => {
    expect(examFileProblems(x1(), format, { bundled: true })).toEqual([]);
  });

  it('names a missing part and an unknown part', () => {
    const file = x1();
    delete file.parts['hoeren-2'];
    file.parts['lesen-9'] = file.parts['lesen-1'];
    const problems = examFileProblems(file, format);
    expect(problems).toContain('missing part hoeren-2');
    expect(problems).toContain('unknown part lesen-9');
  });

  it('checks every part against its format part, prefixed with the part id', () => {
    const file = x1();
    file.parts['lesen-2'] = file.parts['lesen-1'];
    expect(examFileProblems(file, format).some((p) => p.startsWith('lesen-2: the part needs passage_questions'))).toBe(true);
  });

  it('runs the audio content checks on listening parts', () => {
    const file = x1();
    const set = file.parts['hoeren-1'];
    delete (set.content as { questions: { evidence?: string }[] }).questions[0].evidence;
    expect(examFileProblems(file, format)).toContain('hoeren-1: question 1: evidence is required');
  });

  it('checks the ids, the format and the version', () => {
    const file = { ...x1(), examId: 'telc-b1__g1a2b3c', formatId: 'telc-b2', version: '' };
    const problems = examFileProblems(file, format, { bundled: true });
    expect(problems).toContain('examId telc-b1__g1a2b3c: bundled exams are named telc-b1__x<number>');
    expect(problems).toContain('formatId telc-b2 does not match the format telc-b1');
    expect(problems).toContain('version must be a non-empty string');
    expect(examFileProblems({ ...x1(), examId: '../etc' }, format)).toContain('examId ../etc must look like telc-b1__<letters and digits>');
  });

  it('refuses a malformed file without throwing', () => {
    expect(examFileProblems(null as unknown as ExamFile, format)).toEqual(['the exam file must be an object']);
    const file = x1();
    (file.parts as Record<string, unknown>)['lesen-1'] = { taskType: 'matching', content: null, explanations: [] };
    expect(examFileProblems(file, format).some((p) => p.startsWith('lesen-1: '))).toBe(true);
  });

  it('builds set ids from the exam and part ids', () => {
    expect(examSetId('telc-b1__x1', 'lesen-1')).toBe('telc-b1__x1__lesen-1');
  });
});
