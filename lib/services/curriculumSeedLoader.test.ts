import { testUser } from '@/test/users';
import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createDbClient } from '../db/client';
import { loadSeedIfNeeded } from './curriculumSeedLoader';

function writeSeedFile(
  dir: string,
  name: string,
  seedVersion: string,
  overrides: Partial<{
    lessons: { id: string; track: string; explanation: string | null }[];
    withMilestones: boolean;
  }> = {}
) {
  writeFileSync(
    join(dir, name),
    JSON.stringify({
      seedVersion,
      formatVersion: 3,
      track: 'generic',
      level: 'A1',
      milestones:
        overrides.withMilestones === false
          ? []
          : [
              {
                milestone: { id: 'm1', track: 'generic', level: 'A1', title: 'M1', titleDe: 'M1 (de)', description: null, descriptionDe: null, difficultyRank: 1 },
                lessonIds: ['l1'],
              },
            ],
      lessons: (overrides.lessons ?? [
        {
          id: 'l1',
          track: 'generic',
          sourceLevel: 'A1',
          skill: 'grammar',
          title: 'L1',
          explanation: 'Canonical explanation',
          examples: ['ex'],
        },
      ]).map((l: any) => ({
        ...l,
        titleDe: `${l.title} (de)`,
        explanationDe: l.explanation ? `${l.explanation} (de)` : null,
        examplesDe: l.examples ? l.examples.map((e: string) => `${e} (de)`) : null,
      })),
      exercises: [],
      prerequisites: [],
    })
  );
}

describe('loadSeedIfNeeded', () => {
  it('loads seed data into an empty DB and records the seed version', () => {
    const db = createDbClient(':memory:');
    testUser(db);
    const seedDir = mkdtempSync(join(tmpdir(), 'gait-seed-'));
    writeSeedFile(seedDir, 'generic-a1.json', '1');

    loadSeedIfNeeded(db, seedDir);

    const lesson = db.prepare('SELECT title, track FROM lessons WHERE id = ?').get('l1') as any;
    expect(lesson.title).toBe('L1');
    expect(lesson.track).toBe('generic');
    const meta = db.prepare('SELECT seed_version FROM curriculum_meta WHERE id = 1').get() as any;
    expect(meta.seed_version).toBe('1');
  });

  it('does nothing when the bundled seed version matches what is already loaded', () => {
    const db = createDbClient(':memory:');
    testUser(db);
    const seedDir = mkdtempSync(join(tmpdir(), 'gait-seed-'));
    writeSeedFile(seedDir, 'generic-a1.json', '1');
    loadSeedIfNeeded(db, seedDir);

    db.prepare('UPDATE lessons SET title = ? WHERE id = ?').run('User-modified title', 'l1');
    loadSeedIfNeeded(db, seedDir);

    const lesson = db.prepare('SELECT title FROM lessons WHERE id = ?').get('l1') as any;
    expect(lesson.title).toBe('User-modified title');
  });

  it('upserts changed content when the seed version is newer', () => {
    const db = createDbClient(':memory:');
    testUser(db);
    const seedDir = mkdtempSync(join(tmpdir(), 'gait-seed-'));
    writeSeedFile(seedDir, 'generic-a1.json', '1');
    loadSeedIfNeeded(db, seedDir);

    writeSeedFile(seedDir, 'generic-a1.json', '2');
    loadSeedIfNeeded(db, seedDir);

    const meta = db.prepare('SELECT seed_version FROM curriculum_meta WHERE id = 1').get() as any;
    expect(meta.seed_version).toBe('2');
  });

  it('never touches profile or memory_store data', () => {
    const db = createDbClient(':memory:');
    testUser(db);
    db.prepare(`INSERT INTO profile (user_id, display_name) VALUES (?, 'Real User')`).run(testUser(db));
    const seedDir = mkdtempSync(join(tmpdir(), 'gait-seed-'));
    writeSeedFile(seedDir, 'generic-a1.json', '1');
    loadSeedIfNeeded(db, seedDir);
    const profile = db.prepare('SELECT display_name FROM profile').get() as any;
    expect(profile.display_name).toBe('Real User');
  });

  it('loads lessons from different tracks independently, without touching lesson_track_overrides', () => {
    const db = createDbClient(':memory:');
    testUser(db);
    const seedDir = mkdtempSync(join(tmpdir(), 'gait-seed-'));
    writeSeedFile(seedDir, 'generic-a1.json', '1', {
      withMilestones: false,
      lessons: [
        {
          id: 'l1-generic',
          track: 'generic',
          sourceLevel: 'A1',
          skill: 'grammar',
          title: 'L1 (generic)',
          explanation: 'Generic explanation',
          examples: null,
        },
        {
          id: 'l1-telc',
          track: 'telc',
          sourceLevel: 'A1',
          skill: 'grammar',
          title: 'L1 (telc)',
          explanation: 'telc-specific explanation',
          examples: null,
        },
      ] as any,
    });
    loadSeedIfNeeded(db, seedDir);

    const genericLesson = db.prepare('SELECT explanation, track FROM lessons WHERE id = ?').get('l1-generic') as any;
    const telcLesson = db.prepare('SELECT explanation, track FROM lessons WHERE id = ?').get('l1-telc') as any;
    expect(genericLesson.explanation).toBe('Generic explanation');
    expect(genericLesson.track).toBe('generic');
    expect(telcLesson.explanation).toBe('telc-specific explanation');
    expect(telcLesson.track).toBe('telc');

    const overrideCount = db.prepare('SELECT count(*) as c FROM lesson_track_overrides').get() as { c: number };
    expect(overrideCount.c).toBe(0);
  });
});

function seedDir(files: Record<string, unknown>): string {
  const dir = mkdtempSync(join(tmpdir(), 'gait-seed-'));
  for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), JSON.stringify(content));
  return dir;
}

function v3(version: string, milestones: { id: string; rank: number; lessonIds: string[] }[], lessonIds: string[]) {
  return {
    seedVersion: version,
    formatVersion: 3,
    track: 'generic',
    level: 'A1',
    milestones: milestones.map((m) => ({
      milestone: { id: m.id, track: 'generic', level: 'A1', title: m.id, titleDe: m.id + ' (de)', description: null, descriptionDe: null, difficultyRank: m.rank },
      lessonIds: m.lessonIds,
    })),
    lessons: lessonIds.map((id) => ({ id, track: 'generic', sourceLevel: 'A1', skill: 'grammar', title: id, titleDe: id + ' (de)', explanation: null, explanationDe: null, examples: null, examplesDe: null })),
    exercises: [],
    prerequisites: [],
  };
}

describe('loadSeedIfNeeded (format v3)', () => {
  it('replaces the track+level structure: moves lessons, shelves unlisted ones, never deletes Unsorted', () => {
    const db = createDbClient(':memory:');
    testUser(db);
    loadSeedIfNeeded(db, seedDir({ 'a.json': v3('1', [{ id: 'm1', rank: 1, lessonIds: ['l1', 'l2'] }], ['l1', 'l2']) }));
    db.exec(`INSERT INTO milestones (id, track, level, title, difficulty_rank) VALUES ('admin-m', 'generic', 'A1', 'Mine', 5);
      INSERT INTO lessons (id, track, source_level, skill, title) VALUES ('mine', 'generic', 'A1', 'grammar', 'Mine');
      INSERT INTO lesson_placements (lesson_id, milestone_id) VALUES ('mine', 'admin-m');`);

    loadSeedIfNeeded(
      db,
      seedDir({ 'a.json': v3('2', [{ id: 'm1', rank: 1, lessonIds: ['l1'] }, { id: 'm2', rank: 2, lessonIds: ['l2'] }], ['l1', 'l2', 'l3']) })
    );

    expect(db.prepare('SELECT lesson_id, milestone_id FROM lesson_placements ORDER BY lesson_id').all()).toEqual([
      { lesson_id: 'l1', milestone_id: 'm1' },
      { lesson_id: 'l2', milestone_id: 'm2' },
      { lesson_id: 'l3', milestone_id: 'generic-a1-unsorted' },
      { lesson_id: 'mine', milestone_id: 'generic-a1-unsorted' },
    ]);
    expect(db.prepare("SELECT id FROM milestones WHERE id = 'admin-m'").get()).toBeUndefined();
    expect(db.prepare("SELECT id FROM milestones WHERE id = 'generic-a1-unsorted'").get()).toBeTruthy();
  });

  it('rejects a file whose German fields or instructions are incomplete, naming the file and the item', () => {
    const db = createDbClient(':memory:');
    testUser(db);
    const seed = v3('1', [{ id: 'm1', rank: 1, lessonIds: ['l1'] }], ['l1']);
    seed.lessons[0].titleDe = '';
    expect(() => loadSeedIfNeeded(db, seedDir({ 'bad.json': seed }))).toThrow('bad.json: lesson l1: German title is required');

    const withExercise = v3('1', [{ id: 'm1', rank: 1, lessonIds: ['l1'] }], ['l1']);
    (withExercise as any).exercises = [
      { id: 'l1__ex1', lessonId: 'l1', track: null, type: 'fill_blank', content: { textWithBlank: 'Ich ___.', correctAnswer: 'bin', instruction: { en: 'Fill in.', de: '' } } },
    ];
    expect(() => loadSeedIfNeeded(db, seedDir({ 'bad2.json': withExercise }))).toThrow(
      'bad2.json: exercise l1__ex1: instruction needs both English and German'
    );
    expect(db.prepare('SELECT COUNT(*) AS n FROM lessons').get()).toEqual({ n: 0 });
  });

  it('rejects a practice exercise that carries an instruction', () => {
    const db = createDbClient(':memory:');
    testUser(db);
    const seed = v3('1', [{ id: 'm1', rank: 1, lessonIds: ['l1'] }], ['l1']);
    (seed as any).practice = [
      { id: 'l1__px1', lessonId: 'l1', type: 'fill_blank', content: { textWithBlank: 'Ich ___.', correctAnswer: 'bin', instruction: { en: 'Fill in.', de: 'Ergänze.' } } },
    ];
    expect(() => loadSeedIfNeeded(db, seedDir({ 'p.json': seed }))).toThrow('p.json: practice l1__px1: practice exercises are German-only');
  });

  it('stores the German fields', () => {
    const db = createDbClient(':memory:');
    testUser(db);
    const seed = v3('1', [{ id: 'm1', rank: 1, lessonIds: ['l1'] }], ['l1']);
    seed.lessons[0] = { ...seed.lessons[0], explanation: 'E', explanationDe: 'D', examples: ['a'], examplesDe: ['b'] } as any;
    loadSeedIfNeeded(db, seedDir({ 'a.json': seed }));
    expect(db.prepare("SELECT title_de, explanation_de, examples_de FROM lessons WHERE id = 'l1'").get()).toEqual({
      title_de: 'l1 (de)',
      explanation_de: 'D',
      examples_de: '["b"]',
    });
    expect(db.prepare("SELECT title_de FROM milestones WHERE id = 'm1'").get()).toEqual({ title_de: 'm1 (de)' });
  });

  it('rejects a v1 file by name and changes nothing', () => {
    const db = createDbClient(':memory:');
    testUser(db);
    const v1 = { seedVersion: '9', track: 'generic', level: 'A1', milestones: [], lessons: [], exercises: [], prerequisites: [] };
    expect(() => loadSeedIfNeeded(db, seedDir({ 'old.json': v1 }))).toThrow(/old\.json uses format none; this app needs format 3 \(bilingual milestones and lessons\)/);
    expect(db.prepare('SELECT COUNT(*) AS n FROM milestones').get()).toEqual({ n: 0 });
  });
});

// B1: the file is the authority for its lessons' seed exercises.
describe('loadSeedIfNeeded exercise conversion', () => {
  const lesson = { id: 'l1', track: 'generic', sourceLevel: 'A1', skill: 'listening', title: 'L1', titleDe: 'L1 (de)', explanation: null, explanationDe: null, examples: null, examplesDe: null };
  const mc = (q: string) => ({ question: q, options: ['ja', 'nein'], correctIndex: 0 });
  const audio = {
    transcript: '[Anna f] Ich komme heute.\n[Ben m] Gut.',
    questions: [{ question: 'Kommt Anna?', options: ['Ja', 'Nein'], correctIndex: 0, evidence: 'Ich komme heute.' }],
  };
  function write(dir: string, seedVersion: string, exercises: { id: string; type: string; content: unknown }[]) {
    writeFileSync(
      join(dir, 'generic-a1.json'),
      JSON.stringify({
        seedVersion,
        formatVersion: 3,
        track: 'generic',
        level: 'A1',
        milestones: [
          { milestone: { id: 'm1', track: 'generic', level: 'A1', title: 'M1', titleDe: 'M1 (de)', description: null, descriptionDe: null, difficultyRank: 1 }, lessonIds: ['l1'] },
        ],
        lessons: [lesson],
        exercises: exercises.map((e) => ({ ...e, lessonId: 'l1', track: null })),
        prerequisites: [],
      })
    );
  }
  const ids = (db: ReturnType<typeof createDbClient>) =>
    (db.prepare("SELECT id, type FROM exercises WHERE lesson_id = 'l1' ORDER BY id").all() as { id: string; type: string }[]);

  it('removes seed exercises that left the file, with their attempts, and keeps completions and admin exercises', () => {
    const db = createDbClient(':memory:');
    testUser(db);
    const dir = mkdtempSync(join(tmpdir(), 'gait-seed-'));
    write(dir, '1', [
      { id: 'l1__ex0', type: 'multiple_choice', content: mc('A?') },
      { id: 'l1__ex1', type: 'multiple_choice', content: mc('B?') },
    ]);
    loadSeedIfNeeded(db, dir);
    db.exec(`
      INSERT INTO exercises (id, lesson_id, type, content) VALUES ('l1__ex-ab12', 'l1', 'multiple_choice', '{"question":"Admin?","options":["ja","nein"],"correctIndex":0}');
      INSERT INTO lesson_attempts (user_id, exercise_id, lesson_id, source, result, answer_text, answered_at, answered_on)
        VALUES ('test-user', 'l1__ex0', 'l1', 'lesson', 'correct', 'ja', '2026-09-24T10:00:00.000Z', '2026-09-24');
      INSERT INTO lesson_completions (user_id, lesson_id, completed_at) VALUES ('test-user', 'l1', '2026-09-24T10:00:00.000Z');
    `);

    write(dir, '2', [{ id: 'l1__ex2', type: 'audio_questions', content: audio }]);
    loadSeedIfNeeded(db, dir);

    expect(ids(db)).toEqual([
      { id: 'l1__ex-ab12', type: 'multiple_choice' },
      { id: 'l1__ex2', type: 'audio_questions' },
    ]);
    expect(db.prepare("SELECT COUNT(*) AS n FROM lesson_attempts WHERE exercise_id = 'l1__ex0'").get()).toEqual({ n: 0 });
    expect(db.prepare("SELECT COUNT(*) AS n FROM lesson_completions WHERE lesson_id = 'l1'").get()).toEqual({ n: 1 });
  });

  it('updates the type of an exercise that keeps its id', () => {
    const db = createDbClient(':memory:');
    testUser(db);
    const dir = mkdtempSync(join(tmpdir(), 'gait-seed-'));
    write(dir, '1', [{ id: 'l1__ex1', type: 'multiple_choice', content: mc('A?') }]);
    loadSeedIfNeeded(db, dir);
    write(dir, '2', [{ id: 'l1__ex1', type: 'audio_questions', content: audio }]);
    loadSeedIfNeeded(db, dir);
    expect(ids(db)).toEqual([{ id: 'l1__ex1', type: 'audio_questions' }]);
    expect(JSON.parse((db.prepare("SELECT content FROM exercises WHERE id = 'l1__ex1'").get() as { content: string }).content)).toEqual(audio);
  });
});
