// Fixtures for the level exam component tests: a telc B1 node, written and oral sittings, and part runs.
import type { ExamNodeView, PartRun, SittingPartView, SittingView } from '@/lib/services/examSittingService';
import type { ExamPart } from '@/lib/exam/formats';
import type { WritingRubric } from '@/lib/writing/rubric';

export const T0 = '2026-09-30T10:00:00.000Z';
export const at = (minutes: number) => new Date(Date.parse(T0) + minutes * 60_000).toISOString();

const crit = (id: string, en: string) => ({ id, name: { en, de: en }, points: { A: 15, B: 9, C: 3, D: 0 }, descriptors: { A: 'a', B: 'b', C: 'c', D: 'd' } });
export const RUBRIC: WritingRubric = { criteria: [crit('aufgabe', 'Task completion'), crit('richtigkeit', 'Formal accuracy')] };

export const LESEN: ExamPart = {
  id: 'lesen-1',
  skill: 'reading',
  title: { en: 'Reading 1', de: 'Leseverstehen 1' },
  taskType: 'passage_questions',
  items: 2,
  points: 25,
  minutes: 20,
  instructions: 'Lesen Sie den Text.',
};
export const SCHREIBEN: ExamPart = {
  id: 'schreiben',
  skill: 'writing',
  title: { en: 'Writing', de: 'Schriftlicher Ausdruck' },
  taskType: 'letter',
  items: 1,
  points: 45,
  minutes: 30,
  instructions: 'Schreiben Sie einen Brief.',
  rubric: RUBRIC,
};
export const SPRECHEN = (n: number): ExamPart => ({
  id: `sprechen-${n}`,
  skill: 'speaking',
  title: { en: `Speaking ${n}`, de: `Mündlicher Ausdruck ${n}` },
  taskType: 'spoken',
  items: 1,
  points: 25,
  minutes: 5,
  instructions: `Sprechen Sie (Teil ${n}).`,
  rubric: RUBRIC,
});

const partView = (p: ExamPart, extra: Partial<SittingPartView> = {}): SittingPartView => ({
  partId: p.id,
  title: p.title,
  skill: p.skill,
  taskType: p.taskType,
  minutes: p.minutes,
  points: p.points,
  attemptId: null,
  submitted: false,
  score: null,
  ...extra,
});

const blockState = (written: object, oral: object) => [
  { block: 'written' as const, passed: false, retryAt: null, ...written },
  { block: 'oral' as const, passed: false, retryAt: null, ...oral },
];

export function node(state: ExamNodeView['state'] = { status: 'open', blocks: blockState({}, {}) }, extra: Partial<ExamNodeView> = {}): ExamNodeView {
  return {
    formatId: 'telc-b1',
    name: 'telc Deutsch B1',
    state,
    blocks: [
      { id: 'written', title: { en: 'Written exam', de: 'Schriftliche Prüfung' }, minutes: 150, prepMinutes: null, passRatio: 0.6, passBy: 'block', parts: [] },
      { id: 'oral', title: { en: 'Oral exam', de: 'Mündliche Prüfung' }, minutes: 15, prepMinutes: 20, passRatio: 0.6, passBy: 'block', parts: [] },
    ],
    ...extra,
  };
}
export const cooldownState = (retryAt: string): ExamNodeView['state'] => ({ status: 'cooldown', retryAt, blocks: blockState({ passed: true }, { retryAt }) });

export function written(extra: Partial<SittingView> = {}): SittingView {
  return {
    id: 11,
    examId: 'telc-b1__x1',
    formatId: 'telc-b1',
    track: 'telc',
    level: 'B1',
    block: 'written',
    status: 'in_progress',
    startedAt: T0,
    deadlineAt: at(150),
    finishedAt: null,
    serverNow: T0,
    notes: null,
    parts: [partView(LESEN), partView(SCHREIBEN)],
    ...extra,
  };
}

export const SHEET = (n: number) => ({
  situation: `Situation ${n}: Sie planen eine Feier.`,
  materials: [{ title: `Blatt ${n}`, points: ['Wann?', 'Wo?'] }],
  examinerIntro: 'Guten Tag.',
  partner: { name: 'Jonas', gender: 'm' as const, profile: 'Kursteilnehmer' },
  turns: 2,
});

export function oral(extra: Partial<SittingView> = {}): SittingView {
  return {
    ...written(),
    id: 12,
    block: 'oral',
    status: 'preparing',
    deadlineAt: at(20),
    parts: [1, 2].map((n) => partView(SPRECHEN(n))),
    sheets: [1, 2].map((n) => ({ partId: `sprechen-${n}`, view: SHEET(n) })),
    ...extra,
  };
}

export const LESEN_RUN: PartRun = {
  attemptId: 101,
  partId: 'lesen-1',
  part: LESEN,
  set: { id: 'telc-b1__x1__lesen-1', view: { passage: 'Anna wohnt in Köln.', questions: [{ question: 'Wer?', options: ['Anna', 'Ben'] }, { question: 'Wo?', options: ['Köln', 'Bonn'] }] } },
  minutes: 20,
  startedAt: T0,
  draft: null,
};
export const SCHREIBEN_RUN: PartRun = {
  attemptId: 102,
  partId: 'schreiben',
  part: SCHREIBEN,
  set: { id: 'telc-b1__x1__schreiben', view: { tasks: [{ situation: 'Ihr Freund lädt Sie ein.', leitpunkte: ['Dank'], register: 'informal', wordTarget: { min: 80, max: 120 } }] } },
  minutes: 30,
  startedAt: T0,
  draft: null,
};
export const spokenRun = (n: number, startedAt = T0): PartRun => ({
  attemptId: 200 + n,
  partId: `sprechen-${n}`,
  part: SPRECHEN(n),
  set: { id: `telc-b1__x1__sprechen-${n}`, view: SHEET(n) },
  minutes: 5,
  startedAt,
  draft: null,
  spoken: { set: SHEET(n), turns: [{ speaker: 'examiner', text: 'Guten Tag.', clipId: `intro-${n}`, audio: false }], state: 'student' },
});

export { partView };
