import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SeedFile } from './curriculumSeedLoader';
import { readFormat } from '../exam/formats';
import { LEVELS, TRACKS } from '../tutoring/levels';
import { audioContentProblems } from '../../scripts/audio-content-checks';
import { FORM_LESSONS, LETTER_WORDS } from '../../scripts/merge-lesson-exercises';

// One coverage test for all 15 track+levels. Each track+level has a level inventory
// (data/inventory/<level>.json), exam items derived from its format, a coverage map
// (data/inventory/<key>-coverage.json: item id -> lesson ids, plus `_new`), and its seed.

const readText = (...p: string[]) => readFileSync(join(process.cwd(), ...p), 'utf8');
const read = (...p: string[]) => JSON.parse(readText(...p));

type InventoryItem = { id: string; kind: string; label: string; labelDe: string };
type Coverage = Record<string, string[]> & { _new?: string[] };
type Exercise = SeedFile['exercises'][number];

// Each content task adds its key here once its coverage map is complete (Task 16 removes the gate).
const DONE = new Set(['telc-b1', 'telc-a1', 'telc-a2', 'telc-b2', 'telc-c1', 'generic-a1', 'generic-a2', 'goethe-a1', 'goethe-a2', 'goethe-b1', 'goethe-b2', 'goethe-c1', 'generic-b2', 'generic-c1', 'generic-b1']);

const TYPES_BY_SKILL: Record<string, string[]> = {
  grammar: ['multiple_choice', 'fill_blank', 'cloze'],
  vocabulary: ['multiple_choice', 'fill_blank', 'cloze', 'flashcard'],
  reading: ['passage_questions', 'matching', 'cloze', 'multiple_choice', 'free_text'],
  listening: ['audio_questions', 'multiple_choice', 'free_text'],
  // cloze only for a form-part lesson (FORM_LESSONS), in place of the letter.
  writing: ['free_text', 'letter', 'multiple_choice', 'fill_blank', 'cloze'],
  speaking: ['free_text', 'spoken_response', 'multiple_choice', 'fill_blank'],
};
const TASK_TYPES = new Set(['passage_questions', 'matching', 'cloze', 'audio_questions', 'letter', 'spoken_response']);
const KIND_PREFIX: Record<string, string> = { grammar: 'g-', theme: 't-', communication: 'k-' };

// Practices in an exercise: a task-type exercise counts once per question, item, gap, or Leitpunkt.
function practices(e: Exercise): number {
  const c = e.content as Record<string, unknown[] | undefined> & { tasks?: { leitpunkte?: unknown[] }[] };
  switch (e.type) {
    case 'passage_questions':
    case 'audio_questions':
      return c.questions?.length ?? 0;
    case 'matching':
      return c.items?.length ?? 0;
    case 'cloze':
      return c.gaps?.length ?? 0;
    case 'letter':
      return (c.tasks ?? []).reduce((n, t) => n + (t.leitpunkte?.length ?? 0), 0);
    default:
      return 1;
  }
}

const inventories = new Map(LEVELS.map((level) => [level, read('data', 'inventory', `${level.toLowerCase()}.json`) as InventoryItem[]]));

describe('level inventories', () => {
  it.each([...inventories])('%s: unique ids, prefixed to match their kind, with both labels', (_level, inventory) => {
    expect(new Set(inventory.map((i) => i.id)).size).toBe(inventory.length);
    for (const item of inventory) {
      expect(KIND_PREFIX[item.kind], `${item.id} kind ${item.kind}`).toBeDefined();
      expect(item.id.startsWith(KIND_PREFIX[item.kind]), item.id).toBe(true);
      expect(item.label.trim(), item.id).not.toBe('');
      expect(item.labelDe.trim(), item.id).not.toBe('');
    }
  });

  it('keeps every item at one level', () => {
    const ids = [...inventories.values()].flatMap((inv) => inv.map((i) => i.id));
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });

  it.each(LEVELS)('%s: is written as 2-space JSON with a trailing newline', (level) => {
    const text = readText('data', 'inventory', `${level.toLowerCase()}.json`);
    expect(text).toBe(JSON.stringify(JSON.parse(text), null, 2) + '\n');
  });
});

describe('lesson ids', () => {
  it('are unique across the 15 seed files', () => {
    const ids = TRACKS.flatMap((t) => LEVELS.flatMap((l) => (read('data', 'curriculum-seed', `${t}-${l.toLowerCase()}.json`) as SeedFile).lessons.map((x) => x.id)));
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });
});

const cases = TRACKS.flatMap((track) => LEVELS.map((level) => [track, level] as const));

describe.each(cases)('coverage %s %s', (track, level) => {
  const key = `${track}-${level.toLowerCase()}`;
  const inventory = inventories.get(level)!;
  const format = readFormat(key)!;
  const examItems = [...format.parts.map((p) => `e-${p.id}`), 'e-sprachbausteine-practice'];
  const coverage = read('data', 'inventory', `${key}-coverage.json`) as Coverage;
  const seed = read('data', 'curriculum-seed', `${key}.json`) as SeedFile;
  const lessonIds = new Set(seed.lessons.map((l) => l.id));
  const mapped = new Set(Object.entries(coverage).filter(([k]) => k !== '_new').flatMap(([, ids]) => ids));
  // telc B1's 1b lessons allowed 9 exercises (and the spec forbids rewriting them); new lessons elsewhere stay within 8.
  const maxExercises = key === 'telc-b1' ? 9 : 8;
  const lessonPrefix = track === 'generic' ? `${level.toLowerCase()}-` : `${level.toLowerCase()}-${track}-`;

  it('is written as 2-space JSON with a trailing newline', () => {
    const text = readText('data', 'inventory', `${key}-coverage.json`);
    expect(text).toBe(JSON.stringify(JSON.parse(text), null, 2) + '\n');
  });

  it.skipIf(!DONE.has(key))('covers every inventory item and exam part', () => {
    for (const id of [...inventory.map((i) => i.id), ...examItems]) expect(coverage[id]?.length ?? 0, id).toBeGreaterThan(0);
  });

  it.skipIf(!DONE.has(key))('has exactly the inventory and exam items as keys', () => {
    const expected = [...new Set([...inventory.map((i) => i.id), ...examItems, '_new'])].sort();
    expect(Object.keys(coverage).sort()).toEqual(expected);
  });

  it('maps only real lessons, each with at least 2 practices', () => {
    for (const id of mapped) {
      expect(lessonIds.has(id), id).toBe(true);
      const count = seed.exercises.filter((e) => e.lessonId === id).reduce((n, e) => n + practices(e), 0);
      expect(count, `${id} practices`).toBeGreaterThanOrEqual(2);
    }
  });

  it.skipIf(!DONE.has(key))('maps every lesson', () => {
    for (const id of lessonIds) expect(mapped.has(id), `${id} is not mapped`).toBe(true);
  });

  // The UI never shuffles options, so a bias in answer positions would give the answers away.
  it('does not bias answer positions in new lessons', () => {
    const newIds = new Set(coverage._new ?? []);
    let total = 0;
    let first = 0;
    for (const e of seed.exercises.filter((x) => newIds.has(x.lessonId))) {
      const c = e.content as { correctIndex?: number; gaps?: { mode: string; correctIndex?: number; answer?: unknown }[]; bank?: string[] };
      if (e.type === 'multiple_choice') {
        total++;
        if (c.correctIndex === 0) first++;
      }
      if (e.type === 'cloze') {
        for (const g of c.gaps ?? []) {
          if (g.mode === 'select') {
            total++;
            if (g.correctIndex === 0) first++;
          }
        }
        const bankGaps = (c.gaps ?? []).filter((g) => g.mode === 'bank');
        if (bankGaps.length > 1) {
          const inGapOrder = bankGaps.every((g, i) => g.answer === i);
          expect(inGapOrder, `${e.id} lists the bank words in gap order`).toBe(false);
        }
      }
    }
    if (total > 0) expect(first / total, `share of correct answers at position 0 (${first} of ${total})`).toBeLessThanOrEqual(0.4);
  });

  it('keeps new lessons well-formed', () => {
    const newIds = coverage._new ?? [];
    expect(new Set(newIds).size, 'duplicate _new ids').toBe(newIds.length);
    for (const id of newIds) {
      const lesson = seed.lessons.find((l) => l.id === id)!;
      expect(lesson, id).toBeDefined();
      expect(mapped.has(id), `${id} is new but not mapped`).toBe(true);
      expect(id.startsWith(lessonPrefix), `${id} prefix`).toBe(true);
      if (track === 'generic') expect(/^[a-c][12]-(telc|goethe)-/.test(id), `${id} prefix`).toBe(false);

      const exercises = seed.exercises.filter((e) => e.lessonId === id);
      expect(exercises.length, `${id} exercise count`).toBeGreaterThanOrEqual(4);
      expect(exercises.length, `${id} exercise count`).toBeLessThanOrEqual(maxExercises);
      exercises.forEach((e, i) => expect(e.id, id).toBe(`${id}__ex${i}`));
      for (const e of exercises) expect(TYPES_BY_SKILL[lesson.skill], `${e.id} ${e.type}`).toContain(e.type);

      const count = (type: string) => exercises.filter((e) => e.type === type).length;
      if (lesson.skill === 'reading') {
        expect(count('passage_questions') + count('matching') + count('cloze'), `${id} reading tasks`).toBeGreaterThanOrEqual(2);
      }
      if (lesson.skill === 'listening') expect(count('audio_questions'), `${id} audio_questions`).toBeGreaterThanOrEqual(2);
      if (lesson.skill === 'writing') {
        if (FORM_LESSONS.has(id)) expect(count('cloze'), `${id} form cloze`).toBeGreaterThanOrEqual(1);
        else {
          expect(count('letter'), `${id} letter`).toBeGreaterThanOrEqual(1);
          expect(count('cloze'), `${id} cloze is for form lessons only`).toBe(0);
        }
      }
      if (lesson.skill === 'speaking') expect(count('spoken_response'), `${id} spoken_response`).toBeGreaterThanOrEqual(1);
      if (lesson.skill === 'writing' || lesson.skill === 'speaking') {
        expect(exercises.some((e) => !['letter', 'spoken_response'].includes(e.type)), `${id} needs a reviewable exercise`).toBe(true);
      }

      for (const e of exercises) {
        const c = e.content as Record<string, unknown>;
        if (TASK_TYPES.has(e.type)) expect(c.instruction, `${e.id} instruction`).toBeDefined();
        if (e.type === 'multiple_choice') {
          const mc = c as { options: string[]; correctIndex: number };
          expect(mc.correctIndex >= 0 && mc.correctIndex < mc.options.length, e.id).toBe(true);
        }
        if (e.type === 'audio_questions') expect(audioContentProblems(e.content).errors, e.id).toEqual([]);
        if (e.type === 'letter') {
          const tasks = (c.tasks ?? []) as { wordTarget: { min: number; max: number } }[];
          expect(tasks, `${e.id} tasks`).toHaveLength(1);
          const range = LETTER_WORDS[level];
          for (const t of tasks) {
            expect(t.wordTarget.min, `${e.id} wordTarget.min`).toBeGreaterThanOrEqual(range.min);
            expect(t.wordTarget.max, `${e.id} wordTarget.max`).toBeLessThanOrEqual(range.max);
          }
        }
        if (e.type === 'spoken_response') expect(String(c.prompt ?? '').trim(), `${e.id} prompt`).not.toBe('');
      }
    }
  });
});
