import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDbClient } from '../db/client';
import { createPracticeService, PracticeError, toPracticeErrorResponse } from './practiceService';
import { addListeningExercise, addPracticeExercise, listeningContent, listeningHash, markComplete, seedTutoringCurriculum } from '@/test/tutoringFixtures';
import { testUser } from '@/test/users';

function reply(exercises: unknown[]) {
  return { ok: true as const, text: JSON.stringify({ exercises }) };
}

const mc = (q: string) => ({ type: 'multiple_choice', content: { question: q, options: ['ja', 'nein'], correctIndex: 0 } });

function setup(generate = vi.fn().mockResolvedValue(reply([]))) {
  const db = createDbClient(':memory:');
  seedTutoringCurriculum(db);
  markComplete(db, 'a1-greet');
  const gradeFreeText = vi.fn().mockResolvedValue({ ok: true, result: 'almost', feedback: { en: 'Almost.', de: 'Fast.' } });
  const service = createPracticeService(db, { userId: testUser(db), generate, gradeFreeText, now: () => new Date('2026-09-29T10:00:00.000Z') });
  const count = (sql: string) => (db.prepare(sql).get() as { n: number }).n;
  return { db, service, generate, gradeFreeText, count };
}

describe('practiceService.serveBatch', () => {
  it('refuses a lesson that is unknown, locked, or not completed by the student', async () => {
    const { service } = setup();
    await expect(service.serveBatch('nope')).rejects.toMatchObject({ kind: 'not_found' });
    await expect(service.serveBatch('a2-past')).rejects.toMatchObject({ code: 'level_locked', params: { level: 'A2' } });
    await expect(service.serveBatch('a1-sein')).rejects.toMatchObject({ kind: 'not_completed', code: 'lesson_not_completed' });
  });

  it('serves unseen, non-rejected pool exercises first and marks them seen, without calling the AI', async () => {
    const { db, service, generate, count } = setup();
    for (let i = 1; i <= 6; i++) addPracticeExercise(db, `px-${i}`, 'a1-greet', { createdAt: `2026-09-29T10:00:0${i}.000Z` });
    db.prepare("UPDATE practice_exercises SET review_status = 'rejected' WHERE id = 'px-1'").run();
    const batch = await service.serveBatch('a1-greet');
    expect(batch.exercises.map((e) => e.id)).toEqual(['px-2', 'px-3', 'px-4', 'px-5', 'px-6']);
    expect(batch.exercises[0]).toEqual({ id: 'px-2', type: 'multiple_choice', question: 'Question px-2?', options: ['ja', 'nein'] });
    expect(count('SELECT COUNT(*) AS n FROM practice_seen')).toBe(5);
    expect(generate).not.toHaveBeenCalled();
  });

  it('generates only what is missing, keeping valid, allowed, new exercises', async () => {
    const generate = vi.fn().mockResolvedValue(
      reply([
        { type: 'multiple_choice', content: { question: 'HOW do you greet someone?', options: ['Hallo', 'Tschüss'], correctIndex: 0 } },
        mc('Neu 1?'),
        { type: 'flashcard', content: { front: 'die Katze', back: 'the cat' } },
        { type: 'free_text', content: { prompt: 'Write.', modelAnswer: 'x' } },
        { type: 'multiple_choice', content: { question: 'Bad', options: ['one'], correctIndex: 0 } },
        mc('Neu 2?'),
        mc('Neu 3?'),
      ])
    );
    const { db, service, count } = setup(generate);
    addPracticeExercise(db, 'px-1', 'a1-greet');
    addPracticeExercise(db, 'px-2', 'a1-greet');

    const batch = await service.serveBatch('a1-greet');
    // Review Focus 3: the AI returned more usable exercises than needed; only 3 are kept.
    expect(batch.exercises).toHaveLength(5);
    expect(batch.exercises.slice(0, 2).map((e) => e.id)).toEqual(['px-1', 'px-2']);
    expect(batch.exercises.slice(2).map((e) => (e.type === 'multiple_choice' ? e.question : e.type))).toEqual([
      'Neu 1?',
      'flashcard',
      'Neu 2?',
    ]);
    expect(count("SELECT COUNT(*) AS n FROM practice_exercises WHERE review_status = 'unreviewed'")).toBe(5);
    expect(count('SELECT COUNT(*) AS n FROM practice_seen')).toBe(5);
    // Admin notifications: the new pool items, in-app only.
    expect(db.prepare("SELECT kind, severity, body FROM admin_notifications").all()).toEqual([
      { kind: 'pool_items', severity: 'info', body: '3 new items to review' },
    ]);
    const { systemPrompt } = generate.mock.calls[0][0];
    expect(systemPrompt).toContain('Write exactly 3 new exercises. Use only these types: multiple_choice, flashcard.');
  });

  it('never re-generates an exercise that already exists in the pool, even a rejected one', async () => {
    const generate = vi.fn().mockResolvedValue(reply([mc('Old?'), mc('Fresh?')]));
    const { db, service } = setup(generate);
    addPracticeExercise(db, 'px-old', 'a1-greet', { status: 'rejected', content: { question: 'Old?', options: ['ja', 'nein'], correctIndex: 0 } });
    const batch = await service.serveBatch('a1-greet');
    expect(batch.exercises.map((e) => (e.type === 'multiple_choice' ? e.question : ''))).toEqual(['Fresh?']);
  });

  it('serves a short batch when generation fails but the pool had something', async () => {
    const { db, service } = setup(vi.fn().mockResolvedValue({ ok: false, error: 'No AI provider is set up', code: 'no_provider' }));
    addPracticeExercise(db, 'px-1', 'a1-greet');
    expect((await service.serveBatch('a1-greet')).exercises.map((e) => e.id)).toEqual(['px-1']);
  });

  it('fails with the AI error when there is nothing at all to serve', async () => {
    const noProvider = setup(vi.fn().mockResolvedValue({ ok: false, error: 'No AI provider is set up', code: 'no_provider' }));
    await expect(noProvider.service.serveBatch('a1-greet')).rejects.toMatchObject({ kind: 'ai_failed', code: 'no_provider' });

    const malformed = setup(vi.fn().mockResolvedValue({ ok: true, text: 'Sorry, no.' }));
    await expect(malformed.service.serveBatch('a1-greet')).rejects.toMatchObject({ code: 'ai_bad_reply' });

    const unusable = setup(vi.fn().mockResolvedValue(reply([{ type: 'free_text', content: { prompt: 'x', modelAnswer: 'y' } }])));
    await expect(unusable.service.serveBatch('a1-greet')).rejects.toMatchObject({ code: 'ai_no_exercises' });
  });

  it('serves no pool flashcards once the lesson is no longer vocabulary', async () => {
    const { db, service } = setup();
    addPracticeExercise(db, 'px-card', 'a1-greet', { type: 'flashcard', content: { front: 'die Katze', back: 'the cat' }, createdAt: '2026-09-29T10:00:01.000Z' });
    addPracticeExercise(db, 'px-mc', 'a1-greet', { createdAt: '2026-09-29T10:00:02.000Z' });
    db.prepare("UPDATE lessons SET skill = 'grammar' WHERE id = 'a1-greet'").run();
    expect((await service.serveBatch('a1-greet')).exercises.map((e) => e.id)).toEqual(['px-mc']);
  });

  it('serves pool flashcards for a vocabulary lesson', async () => {
    const { db, service } = setup();
    addPracticeExercise(db, 'px-card', 'a1-greet', { type: 'flashcard', content: { front: 'die Katze', back: 'the cat' } });
    expect((await service.serveBatch('a1-greet')).exercises.map((e) => e.id)).toEqual(['px-card']);
  });
});

describe('practiceService.gradeAnswer', () => {
  it('grades without recording anything', async () => {
    const { db, service, count } = setup();
    addPracticeExercise(db, 'px-mc', 'a1-greet');
    addPracticeExercise(db, 'px-card', 'a1-greet', { type: 'flashcard', content: { front: 'der Hund', back: 'the dog' } });
    expect(await service.gradeAnswer('px-mc', { type: 'multiple_choice', selectedIndex: 1 })).toEqual({ result: 'wrong', correctAnswer: 'ja' });
    expect(await service.gradeAnswer('px-card', { type: 'flashcard', rating: 'knew' })).toEqual({ result: 'correct', correctAnswer: null });
    expect(count('SELECT COUNT(*) AS n FROM lesson_attempts')).toBe(0);
    expect(count('SELECT COUNT(*) AS n FROM exercise_srs_state')).toBe(0);
  });

  it('grades free text with the AI and shows the model answer, without feedback', async () => {
    const { db, service, gradeFreeText } = setup();
    addPracticeExercise(db, 'px-free', 'a1-greet', { type: 'free_text', content: { prompt: 'Greet a friend.', modelAnswer: 'Hallo!' } });
    expect(await service.gradeAnswer('px-free', { type: 'free_text', text: 'Halo!' })).toEqual({ result: 'almost', correctAnswer: 'Hallo!' });
    expect(gradeFreeText).toHaveBeenCalledWith(expect.objectContaining({ prompt: 'Greet a friend.', modelAnswer: 'Hallo!', level: 'A1' }));
  });

  it('records the free-text grader’s mistakes in the error log with source lesson (S7)', async () => {
    const { db, service, gradeFreeText } = setup();
    gradeFreeText.mockResolvedValueOnce({ ok: true, result: 'almost', feedback: null, mistakes: [{ category: 'spelling', wrong: 'Halo', right: 'Hallo' }] });
    addPracticeExercise(db, 'px-free', 'a1-greet', { type: 'free_text', content: { prompt: 'Greet a friend.', modelAnswer: 'Hallo!' } });
    await service.gradeAnswer('px-free', { type: 'free_text', text: 'Halo!' });
    expect(db.prepare('SELECT source, category, wrong FROM error_log').all()).toEqual([{ source: 'lesson', category: 'spelling', wrong: 'Halo' }]);
  });

  it('refuses a letter answer: practice never grades letters', async () => {
    const { db, service } = setup();
    addPracticeExercise(db, 'px-letter', 'a1-greet', {
      type: 'letter',
      content: { tasks: [{ situation: 'S', leitpunkte: ['a', 'b', 'c'], register: 'informal', wordTarget: { min: 20, max: 40 } }] },
    });
    await expect(service.gradeAnswer('px-letter', { type: 'letter', taskIndex: 0, text: 'Liebe Anna' })).rejects.toMatchObject({ kind: 'bad_request' });
  });

  it('reports a missing exercise, a mismatched answer, and an AI failure', async () => {
    const { db, service, gradeFreeText } = setup();
    // Review Focus 2: an exercise promoted or deleted mid-batch is simply gone.
    await expect(service.gradeAnswer('px-gone', { type: 'multiple_choice', selectedIndex: 0 })).rejects.toMatchObject({ code: 'not_found' });
    addPracticeExercise(db, 'px-mc', 'a1-greet');
    await expect(service.gradeAnswer('px-mc', { type: 'fill_blank', text: 'ja' })).rejects.toMatchObject({ kind: 'bad_request' });
    addPracticeExercise(db, 'px-free', 'a1-greet', { type: 'free_text', content: { prompt: 'p', modelAnswer: 'm' } });
    gradeFreeText.mockResolvedValueOnce({ ok: false, error: 'Anthropic returned 429', code: 'ai_failed', params: { detail: 'Anthropic returned 429' } });
    await expect(service.gradeAnswer('px-free', { type: 'free_text', text: 'x' })).rejects.toMatchObject({
      kind: 'ai_failed',
      params: { detail: 'Anthropic returned 429' },
    });
  });
});

describe('toPracticeErrorResponse', () => {
  it('maps kinds to statuses and bodies with codes', () => {
    expect(toPracticeErrorResponse(new PracticeError('x', 'not_found'))).toEqual({ status: 404, body: { error: 'x', code: 'not_found' } });
    expect(toPracticeErrorResponse(new PracticeError('x', 'locked'))).toEqual({ status: 403, body: { error: 'x', code: 'level_locked' } });
    expect(toPracticeErrorResponse(new PracticeError('x', 'not_completed'))).toEqual({ status: 409, body: { error: 'x', code: 'lesson_not_completed' } });
    expect(toPracticeErrorResponse(new PracticeError('x', 'bad_request'))).toEqual({ status: 400, body: { error: 'x', code: 'bad_request' } });
    expect(toPracticeErrorResponse(new PracticeError('x', 'ai_failed', 'no_provider'))).toEqual({ status: 502, body: { error: 'x', code: 'no_provider' } });
    expect(toPracticeErrorResponse(new Error('x'))).toBeNull();
  });
});

// S9: practice skips listening items that can't be heard now, and generates them only while the service is up.
describe('practiceService listening', () => {
  let dataDir: string;
  beforeEach(() => {
    dataDir = mkdtempSync(join(tmpdir(), 'gait-practice-audio-'));
    process.env.GAIT_DATA_DIR = dataDir;
  });
  afterEach(() => {
    rmSync(dataDir, { recursive: true, force: true });
    delete process.env.GAIT_DATA_DIR;
  });

  function listeningSetup(speechUp: () => Promise<boolean>, generate = vi.fn().mockResolvedValue(reply([]))) {
    const db = createDbClient(':memory:');
    seedTutoringCurriculum(db);
    addListeningExercise(db, 'a1-greet__ex3', 'a1-greet');
    markComplete(db, 'a1-greet');
    const service = createPracticeService(db, { userId: testUser(db), generate, now: () => new Date('2026-09-29T10:00:00.000Z'), audio: { speechUp }, notify: { info: async () => {} } });
    return { db, service, generate };
  }

  it('skips an unseen listening item while it cannot be heard, and asks for no listening exercises', async () => {
    const generate = vi.fn().mockResolvedValue(reply([mc('Neu?')]));
    const { db, service } = listeningSetup(async () => false, generate);
    addPracticeExercise(db, 'px-audio', 'a1-greet', { type: 'audio_questions', content: listeningContent('Köln') });
    addPracticeExercise(db, 'px-mc', 'a1-greet');
    const batch = await service.serveBatch('a1-greet');
    expect(batch.exercises.map((e) => e.id)).not.toContain('px-audio');
    expect(batch.exercises.map((e) => e.id)).toContain('px-mc');
    expect(db.prepare("SELECT 1 FROM practice_seen WHERE practice_exercise_id = 'px-audio'").get()).toBeUndefined();
    expect(generate.mock.lastCall![0].systemPrompt).not.toContain('audio_questions');
  });

  it('generates listening exercises while the service is up, queues their audio, and reveals after answering', async () => {
    const generate = vi.fn().mockResolvedValue(reply([{ type: 'audio_questions', content: listeningContent('Bonn') }]));
    const { db, service } = listeningSetup(async () => true, generate);
    expect(generate).not.toHaveBeenCalled();
    const batch = await service.serveBatch('a1-greet');
    expect(generate.mock.lastCall![0].systemPrompt).toContain('audio_questions: {"transcript"');
    const served = batch.exercises.find((e) => e.type === 'audio_questions');
    expect(served).toMatchObject({ audio: { hash: await listeningHash('Bonn'), available: true } });
    expect(db.prepare('SELECT status FROM audio_jobs WHERE hash = ?').get(await listeningHash('Bonn'))).toEqual({ status: 'pending' });
    const outcome = await service.gradeAnswer(served!.id, { type: 'audio_questions', selected: [1] });
    expect(outcome).toMatchObject({ result: 'correct', itemResults: [true], reveal: { evidence: ['Nein, mit dem Bus.'] } });
  });
});
