import { describe, it, expect } from 'vitest';
import { testUser } from '@/test/users';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createDbClient } from '../db/client';
import { validateExerciseContent } from '../curriculum/exerciseContentValidation';
import { prerequisiteScopeViolations } from '../tutoring/gating';
import { loadSeedIfNeeded, type SeedFile } from './curriculumSeedLoader';
import { loadLevelGating } from './levelGating';
import { printsAudio } from '../../scripts/audio-content-checks';

const DIR = join(process.cwd(), 'data', 'curriculum-seed');
const files = readdirSync(DIR).filter((f) => f.endsWith('.json'));
const seeds = files.map((f) => [f, JSON.parse(readFileSync(join(DIR, f), 'utf8')) as SeedFile] as const);

describe('bundled curriculum seeds', () => {
  it('has all 15 track+level files at seed version 28, format 3', () => {
    expect(files).toHaveLength(15);
    for (const [, seed] of seeds) {
      expect(seed.formatVersion).toBe(3);
      expect(seed.seedVersion).toBe('28');
    }
  });

  it.each(seeds)('%s: 3–5 difficulty milestones with titles, descriptions, ids, and ranks', (_file, seed) => {
    expect(seed.milestones.length).toBeGreaterThanOrEqual(3);
    expect(seed.milestones.length).toBeLessThanOrEqual(5);
    const prefix = `${seed.track}-${seed.level.toLowerCase()}-m`;
    for (const { milestone, lessonIds } of seed.milestones) {
      expect(milestone.id.startsWith(`${prefix}${milestone.difficultyRank}-`)).toBe(true);
      expect(Number.isInteger(milestone.difficultyRank) && milestone.difficultyRank >= 1).toBe(true);
      expect(milestone.title.trim()).not.toBe('');
      expect((milestone.description ?? '').trim()).not.toBe('');
      expect(milestone.track).toBe(seed.track);
      expect(milestone.level).toBe(seed.level);
      expect(lessonIds.length).toBeGreaterThan(0);
    }
    const ranks = seed.milestones.map((m) => m.milestone.difficultyRank);
    expect(Math.min(...ranks)).toBe(1);
  });

  it.each(seeds)('%s: places every lesson exactly once', (_file, seed) => {
    const placed = seed.milestones.flatMap((m) => m.lessonIds);
    expect(new Set(placed).size).toBe(placed.length);
    expect([...placed].sort()).toEqual(seed.lessons.map((l) => l.id).sort());
  });

  it.each(seeds)('%s: keeps every prerequisite in the same milestone or a lower rank', (_file, seed) => {
    const placement = new Map<string, { milestoneId: string; rank: number }>();
    for (const { milestone, lessonIds } of seed.milestones) {
      for (const id of lessonIds) placement.set(id, { milestoneId: milestone.id, rank: milestone.difficultyRank });
    }
    const edges = seed.prerequisites.map((p) => ({ lessonId: p.lessonId, prerequisiteId: p.prerequisiteLessonId }));
    expect(prerequisiteScopeViolations(edges, (id) => placement.get(id))).toEqual([]);
  });

  it.each(seeds)('%s: every seed exercise passes content validation', (_file, seed) => {
    for (const e of seed.exercises) {
      expect(validateExerciseContent(e.type, e.content), e.id).toEqual([]);
    }
  });

  it.each(seeds)('%s: every reading lesson has a passage, matching, or cloze exercise', (_f, seed) => {
    for (const lesson of seed.lessons.filter((l) => l.skill === 'reading')) {
      const types = seed.exercises.filter((e) => e.lessonId === lesson.id).map((e) => e.type);
      expect(types.some((t) => ['passage_questions', 'matching', 'cloze'].includes(t)), lesson.id).toBe(true);
    }
  });

  // T13: only the three form-completion lessons go without a letter; they have a form cloze instead.
  const FORM_LESSONS = ['a1-goethe-writing-teil1-form-completion', 'a1-telc-writing-registration-form', 'a2-telc-writing-teil1-form-completion'];
  it.each(seeds)('%s: every writing lesson has a letter exercise (form lessons a form cloze)', (_f, seed) => {
    for (const lesson of seed.lessons.filter((l) => l.skill === 'writing')) {
      const exercises = seed.exercises.filter((e) => e.lessonId === lesson.id);
      const needed = FORM_LESSONS.includes(lesson.id) ? 'cloze' : 'letter';
      expect(exercises.some((e) => e.type === needed), lesson.id).toBe(true);
    }
  });

  it.each(seeds)('%s: every speaking lesson has a spoken_response exercise', (_f, seed) => {
    for (const lesson of seed.lessons.filter((l) => l.skill === 'speaking')) {
      const exercises = seed.exercises.filter((e) => e.lessonId === lesson.id);
      expect(exercises.some((e) => e.type === 'spoken_response'), lesson.id).toBe(true);
    }
  });

  // The 39 Speaking-module lessons; content tasks add more. The per-file spoken_response check above is the real guard.
  it('keeps at least the 39 Speaking-module lessons', () => {
    expect(seeds.flatMap(([, seed]) => seed.lessons.filter((l) => l.skill === 'speaking')).length).toBeGreaterThanOrEqual(39);
  });

  it.each(seeds)('%s: every listening lesson has audio and prints no spoken text', (_f, seed) => {
    for (const lesson of seed.lessons.filter((l) => l.skill === 'listening')) {
      const exercises = seed.exercises.filter((e) => e.lessonId === lesson.id);
      expect(exercises.some((e) => e.type === 'audio_questions'), lesson.id).toBe(true);
      for (const e of exercises) expect(printsAudio(e.content), e.id).toBe(false);
    }
  });

  it('loads into a fresh database with the first rank open in every track+level', () => {
    const db = createDbClient(':memory:');
    loadSeedIfNeeded(db, DIR);
    for (const [, seed] of seeds) {
      const gating = loadLevelGating(db, testUser(db), seed.track, seed.level);
      const first = gating.milestones.filter((m) => m.rank === 1);
      expect(first.length).toBeGreaterThan(0);
      for (const m of first) expect(gating.states.get(m.id)).toBe('open');
    }
  });
});
