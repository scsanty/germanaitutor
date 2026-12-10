// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createDbClient } from '../db/client';
import { readFormat } from '../exam/formats';
import type { TeilSetContent } from '../exam/teilSets';
import type { AiRequest, AiResult } from './aiService';
import { emptyLetterGrade, emptySpokenGrade, gradeLetterPart, scoreObjective } from './partScoring';

const fixture = (partId: string): TeilSetContent =>
  JSON.parse(readFileSync(join(process.cwd(), 'test', 'fixtures', 'teil-sets', 'telc-b1', `${partId}.json`), 'utf8')).sets[0].set;
const format = readFormat('telc-b1')!;
const part = (id: string) => format.parts.find((p) => p.id === id)!;

const LETTER_REPLY = JSON.stringify({
  marks: [],
  criteria: [
    { id: 'aufgabe', grade: 'B', justification_en: 'Ok.', justification_de: 'Ok.' },
    { id: 'gestaltung', grade: 'B', justification_en: 'Ok.', justification_de: 'Ok.' },
    { id: 'richtigkeit', grade: 'C', justification_en: 'Errors.', justification_de: 'Fehler.' },
  ],
  corrected: 'Liebe Anna, danke.',
  summary_en: 'Fair.',
  summary_de: 'Ordentlich.',
});

describe('scoreObjective', () => {
  it('scores the right items out of the part points, with a per-item review', () => {
    const set = fixture('lesen-1');
    const answers = (set.content as { answers: number[] }).answers;
    const right = scoreObjective(set, part('lesen-1'), { type: 'matching', selected: answers });
    expect(right).toMatchObject({ score: 25, maxScore: 25 });
    expect(right.review).toHaveLength(5);
    const twoWrong = scoreObjective(set, part('lesen-1'), { type: 'matching', selected: answers.map((a, i) => (i < 2 ? -1 : a)) });
    expect(twoWrong).toMatchObject({ score: 15, maxScore: 25 });
    expect(twoWrong.review.filter((r) => !r.right)).toHaveLength(2);
  });
});

// Final review I1: exam parts grade typed form gaps loosely.
describe('scoreObjective on a form (typed cloze)', () => {
  it('accepts case, trailing punctuation and umlaut spellings, and still rejects a wrong answer', () => {
    const set = {
      taskType: 'cloze',
      content: { text: '{{1}} {{2}} {{3}} {{4}}', gaps: [{ mode: 'typed', answer: 'Spanien' }, { mode: 'typed', answer: 'ja' }, { mode: 'typed', answer: 'Am Rathausplatz' }, { mode: 'typed', answer: 'Müller' }] },
      explanations: ['', '', '', ''],
    } as unknown as TeilSetContent;
    const p = { ...part('lesen-1'), points: 4 };
    const scored = scoreObjective(set, p, { type: 'cloze', values: ['spanien', 'Ja.', 'AM RATHAUSPLATZ.', 'Mueller'] });
    expect(scored).toMatchObject({ score: 4, maxScore: 4 });
    expect(scoreObjective(set, p, { type: 'cloze', values: ['Spanie', 'nein', 'Am Bahnhof', 'Miller'] })).toMatchObject({ score: 0 });
  });
});

describe('empty grades', () => {
  it('puts every criterion of a spoken rubric at its lowest grade, like an empty letter', () => {
    const rubric = part('sprechen-3').rubric!;
    const grade = emptySpokenGrade(rubric);
    expect(grade).toMatchObject({ points: 0, maxPoints: 30, percent: 0, marks: [], estimate: null, pronunciation: null });
    expect(grade.criteria.map((c) => c.id)).toEqual(rubric.criteria.map((c) => c.id));
    expect(grade.summary.en).toBe('Nothing was said.');
    expect(emptyLetterGrade(part('schreiben').rubric!)).toMatchObject({ points: 0, maxPoints: 45, corrected: '' });
  });
});

describe('gradeLetterPart', () => {
  const set = fixture('schreiben');
  const input = (text: string, taskIndex = 0) => ({ format, part: part('schreiben'), set, answer: { type: 'letter' as const, taskIndex, text } });

  it('grades a letter with the AI on the part rubric', async () => {
    const generate = vi.fn(async (_r: AiRequest): Promise<AiResult> => ({ ok: true, text: LETTER_REPLY }));
    const grade = await gradeLetterPart(createDbClient(':memory:'), input('Liebe Anna, danke für die Einladung.'), { userId: 'u', generate });
    expect(grade).toMatchObject({ points: 21, maxPoints: 45 });
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it('scores an empty letter without the AI, and refuses a task that does not exist', async () => {
    const generate = vi.fn();
    expect(await gradeLetterPart(createDbClient(':memory:'), input('   '), { userId: 'u', generate })).toMatchObject({ points: 0 });
    expect(generate).not.toHaveBeenCalled();
    await expect(gradeLetterPart(createDbClient(':memory:'), input('Hallo', 5), { userId: 'u', generate })).rejects.toMatchObject({ kind: 'bad_request' });
  });

  it('throws ai_failed when the AI fails', async () => {
    const generate = async (): Promise<AiResult> => ({ ok: false, error: 'offline', code: 'ai_failed' });
    await expect(gradeLetterPart(createDbClient(':memory:'), input('Liebe Anna'), { userId: 'u', generate })).rejects.toMatchObject({ kind: 'ai_failed' });
  });
});
