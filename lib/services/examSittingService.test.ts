// @vitest-environment node
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDbClient } from '../db/client';
import type { SpeechProvider, Transcription } from '../speech/speechProvider';
import type { SpokenAnchor } from '../speaking/spokenGrading';
import type { AiRequest, AiResult } from './aiService';
import { createExamContentService } from './examContentService';
import { createExamSittingService, type ExamSittingDeps } from './examSittingService';
import { createSpeechClipMaintenance, createSpeechClipService } from './speechClipService';
import { passLevelExam } from '@/test/tutoringFixtures';
import { closeDueSittings, retryGrading } from '../levelExam/sittingSweeper';
import { testUser } from '@/test/users';

const EXAM = 'telc-b1__x1';
const X1 = JSON.parse(readFileSync(join(process.cwd(), 'data', 'exams', 'telc-b1', `${EXAM}.json`), 'utf8')) as { parts: Record<string, { content: any }> };

// The right answers of each objective part of x1, in its answer shape.
function rightAnswers(partId: string): unknown {
  const c = X1.parts[partId].content;
  if ('answers' in c) return { type: 'matching', selected: c.answers.map((a: number | null) => a) };
  if ('passage' in c) return { type: 'passage_questions', selected: c.questions.map((q: { correctIndex: number }) => q.correctIndex) };
  if ('transcript' in c) return { type: 'audio_questions', selected: c.questions.map((q: { correctIndex: number }) => q.correctIndex) };
  return { type: 'cloze', values: c.gaps.map((g: { mode: string; answer?: unknown; correctIndex?: number }) => (g.mode === 'select' ? g.correctIndex : g.answer)) };
}

const LETTER_TEXT = 'Lieber Daniel, vielen Dank für deine Nachricht. Ich komme gern mit in den Urlaub. Viele Grüße';
// aufgabe B (9) + gestaltung B (9) + richtigkeit C (3) = 21 of 45.
const LETTER_GRADE = JSON.stringify({
  marks: [],
  criteria: [
    { id: 'aufgabe', grade: 'B', justification_en: 'Ok.', justification_de: 'Ok.' },
    { id: 'gestaltung', grade: 'B', justification_en: 'Ok.', justification_de: 'Ok.' },
    { id: 'richtigkeit', grade: 'C', justification_en: 'Errors.', justification_de: 'Fehler.' },
  ],
  corrected: LETTER_TEXT,
  summary_en: 'Fair.',
  summary_de: 'Ordentlich.',
});
const SPOKEN_GRADE = (grade: string) =>
  JSON.stringify({
    marks: [],
    criteria: ['ausdruck', 'aufgabe', 'richtigkeit', 'aussprache'].map((id) => ({ id, grade, justification_en: 'x', justification_de: 'x' })),
    pronunciation_en: 'Clear.',
    pronunciation_de: 'Deutlich.',
    summary_en: 'Good.',
    summary_de: 'Gut.',
  });
const ANCHORS: SpokenAnchor[] = [
  { band: 'A', turns: ['a'], grades: { ausdruck: 'A', aufgabe: 'A', richtigkeit: 'A', aussprache: 'A' }, justification: 'Sehr gut.' },
  { band: 'D', turns: ['a'], grades: { ausdruck: 'D', aufgabe: 'D', richtigkeit: 'D', aussprache: 'D' }, justification: 'Schwach.' },
];

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gait-sitting-'));
  process.env.GAIT_DATA_DIR = dir;
});
afterEach(() => {
  delete process.env.GAIT_DATA_DIR;
  rmSync(dir, { recursive: true, force: true });
});

interface SetupOptions {
  speechUp?: boolean;
  cached?: boolean;
  milestones?: boolean;
  provider?: boolean;
  letterFails?: boolean;
  spokenGrade?: string;
  // B1: use the service's own onPassed (the level check) instead of the spy.
  realOnPassed?: boolean;
}

function setup(opts: SetupOptions = {}) {
  const db = createDbClient(':memory:');
  testUser(db);
  if (opts.milestones !== false) {
    db.exec(`
      INSERT INTO milestones (id, track, level, title, difficulty_rank) VALUES ('t-b1-m1', 'telc', 'B1', 'B1 basics', 1);
      INSERT INTO lessons (id, track, source_level, skill, title) VALUES ('t-b1-l1', 'telc', 'B1', 'grammar', 'Lesson');
      INSERT INTO lesson_placements (lesson_id, milestone_id) VALUES ('t-b1-l1', 't-b1-m1');
      INSERT INTO lesson_completions (user_id, lesson_id, completed_at) VALUES ('test-user', 't-b1-l1', '2026-09-01T00:00:00.000Z');
    `);
  }
  if (opts.provider !== false) {
    db.exec("INSERT INTO provider_connections (user_id, provider_type, selected_model, is_active, last_validated_status) VALUES ('test-user', 'anthropic', 'm', 1, 'valid')");
  }
  createExamContentService(db, { userId: testUser(db) }).loadBundled();
  let now = new Date('2026-09-30T10:00:00.000Z');
  const clock = () => now;
  const state = { letterFails: opts.letterFails ?? false, spokenFails: false, spokenGrade: opts.spokenGrade ?? 'A' };
  const generate = vi.fn(async (request: AiRequest): Promise<AiResult> => {
    if (request.systemPrompt.startsWith('You grade a German letter')) {
      return state.letterFails ? { ok: false, error: 'offline', code: 'ai_failed' } : { ok: true, text: LETTER_GRADE };
    }
    if (request.systemPrompt.startsWith('You grade the speaking')) {
      return state.spokenFails ? { ok: false, error: 'offline', code: 'ai_failed' } : { ok: true, text: SPOKEN_GRADE(state.spokenGrade) };
    }
    return { ok: true, text: JSON.stringify({ speaker: 'partner', text: 'Das finde ich gut.' }) };
  });
  const provider: SpeechProvider = {
    health: async () => ({ ok: true, voices: [] }),
    render: vi.fn(async () => Buffer.from('OggS-rendered')),
    convert: async (d) => d,
    transcribe: vi.fn(async (): Promise<Transcription> => ({ text: '', language: 'de', duration: 1, words: [] })),
  };
  const clipsDir = join(dir, 'speech-tmp');
  const tasks: (() => Promise<void>)[] = [];
  const notify = { raise: vi.fn(async () => {}), resolve: vi.fn(async () => {}), info: vi.fn(async () => {}) };
  const onPassed = vi.fn();
  const issueIfEligible = vi.fn(async (_track: string, _level: string): Promise<unknown> => null);
  const generateExam = vi.fn(async (formatId: string) => {
    await new Promise((r) => setTimeout(r, 20));
    const id = `${formatId}__gtest${generateExam.mock.calls.length}`;
    db.prepare("INSERT INTO exams (id, format_id, kind, review_status, source, created_at) VALUES (?, ?, 'generated', 'unreviewed', 'generated', ?)").run(id, formatId, now.toISOString());
    db.prepare(
      `INSERT INTO teil_sets (id, format_id, part_id, status, content, created_at, exam_id)
       SELECT ? || '__' || part_id, format_id, part_id, 'reserved', content, created_at, ? FROM teil_sets WHERE exam_id = ?`
    ).run(id, id, EXAM);
    return id;
  });
  const deps: Omit<ExamSittingDeps, 'userId'> = {
    now: clock,
    generate,
    audio: { speechUp: async () => opts.speechUp ?? true, cached: () => opts.cached ?? false },
    spoken: { provider, clipsDir, readAnchors: () => ANCHORS },
    notify,
    onPassed: opts.realOnPassed ? undefined : onPassed,
    certificates: { issueIfEligible },
    exams: { generateExam },
    background: (task) => void tasks.push(task),
  };
  const service = createExamSittingService(db, { userId: testUser(db), ...deps });
  const clips = createSpeechClipService(db, { userId: testUser(db), provider, dir: clipsDir, now: clock });
  const say = async (attemptId: number, text: string) => {
    vi.mocked(provider.transcribe).mockResolvedValueOnce({ text, language: 'de', duration: 2, words: text.split(' ').map((word) => ({ word, start: 0, end: 1, probability: 0.9 })) });
    return (await clips.transcribeForScope(`teil:${attemptId}`, Buffer.from('rec'), 'audio/webm')).clipId;
  };
  // Runs the grading the service fired in the background (S7: never awaited by the request).
  const flush = async () => {
    while (tasks.length) await tasks.shift()!();
  };
  const sitting = (id: number) => db.prepare('SELECT * FROM exam_sittings WHERE id = ?').get(id) as Record<string, any>;
  const attempt = (id: number) => db.prepare('SELECT * FROM teil_attempts WHERE id = ?').get(id) as Record<string, any>;
  const advance = (sec: number) => (now = new Date(now.getTime() + sec * 1000));
  // The worker's sweep (B12), routed to this service: every sitting here belongs to the one test user.
  const sweep = { close: () => closeDueSittings(db, { now: clock, serviceFor: () => service }), retry: () => retryGrading(db, { now: clock, serviceFor: () => service }) };
  return { sweep, db, service, generate, provider, notify, onPassed, issueIfEligible, generateExam, say, flush, tasks, sitting, attempt, advance, state, clock, clips, clipsDir };
}

const MIN = 60;
const letter = (text = LETTER_TEXT) => ({ type: 'letter', taskIndex: 0, text });

describe('written sitting', () => {
  it('runs to its deadline: submitted parts, drafts auto-submitted, unanswered parts 0, the draft letter graded, then passed', async () => {
    const { service, flush, sitting, attempt, advance, onPassed, generate, issueIfEligible } = setup();
    // S14: a failing certificate issue never undoes the pass.
    issueIfEligible.mockRejectedValueOnce(new Error('no signing key'));
    const view = await service.start('telc', 'B1', 'written');
    expect(view).toMatchObject({ status: 'in_progress', examId: EXAM, block: 'written', startedAt: '2026-09-30T10:00:00.000Z', deadlineAt: '2026-09-30T12:30:00.000Z' });
    expect(view.parts.map((p) => p.partId)).toEqual(['lesen-1', 'lesen-2', 'lesen-3', 'sprachbausteine-1', 'sprachbausteine-2', 'hoeren-1', 'hoeren-2', 'hoeren-3', 'schreiben']);

    for (const partId of ['lesen-1', 'lesen-2', 'lesen-3', 'hoeren-1']) {
      const run = await service.openPart(view.id, partId);
      expect(attempt(run.attemptId)).toMatchObject({ kind: 'exam', set_id: `${EXAM}__${partId}`, format_id: 'telc-b1', part_id: partId });
      await service.submitPart(view.id, run.attemptId, rightAnswers(partId));
    }
    // A draft is kept but not submitted; the letter is only drafted.
    const hoeren2 = await service.openPart(view.id, 'hoeren-2');
    await service.saveDraft(view.id, hoeren2.attemptId, rightAnswers('hoeren-2'));
    const schreiben = await service.openPart(view.id, 'schreiben');
    expect(schreiben.set.view).toMatchObject({ tasks: expect.any(Array) });
    await service.saveDraft(view.id, schreiben.attemptId, letter());
    expect(generate).not.toHaveBeenCalled();

    // Fix round 1 (I3): the block closes once the 15 s draft grace after the deadline is over.
    advance(150 * MIN + 15);
    const closed = await service.get(view.id);
    // S7: the read closes it and leaves the AI grading to the background.
    expect(closed.status).toBe('grading');
    expect(attempt(hoeren2.attemptId)).toMatchObject({ score: 25, finished_at: expect.any(String) });
    expect(attempt(schreiben.attemptId).finished_at).toBeNull();
    expect(generate).not.toHaveBeenCalled();

    await flush();
    const done = await service.get(view.id);
    // 5 × 25 + the letter's 21 = 146 of 225 (≥ 60%); Sprachbausteine and Hören 3 were never opened.
    expect(done).toMatchObject({ status: 'passed', result: { score: 146, maxScore: 225, percent: 65, passed: true } });
    expect(done.parts.find((p) => p.partId === 'sprachbausteine-1')).toMatchObject({ score: 0, attemptId: null });
    expect(done.parts.find((p) => p.partId === 'schreiben')).toMatchObject({ score: 21 });
    expect(sitting(view.id)).toMatchObject({ status: 'passed', score: 146, max_score: 225, finished_at: '2026-09-30T12:30:00.000Z' });
    expect(attempt(schreiben.attemptId)).toMatchObject({ score: 21, answers: JSON.stringify(letter()) });
    expect(onPassed).toHaveBeenCalledWith(expect.objectContaining({ id: 'telc-b1' }));
    // S14: every passed block asks the certificate service, which issues only for a NaDoch level passed in both.
    expect(issueIfEligible).toHaveBeenCalledWith('telc', 'B1');
  });

  it('ends early on finish, and fails below 60% with a 24 h cooldown', async () => {
    const { service, flush, onPassed, advance, issueIfEligible } = setup();
    const view = await service.start('telc', 'B1', 'written');
    const lesen = await service.openPart(view.id, 'lesen-1');
    await service.submitPart(view.id, lesen.attemptId, rightAnswers('lesen-1'));
    const schreiben = await service.openPart(view.id, 'schreiben');
    await service.submitPart(view.id, schreiben.attemptId, letter(''));
    advance(10 * MIN);
    expect((await service.finish(view.id)).status).toBe('grading');
    await flush();
    // Only Lesen 1 (25), an empty letter (0): 25 of 225.
    expect(await service.get(view.id)).toMatchObject({ status: 'failed', finishedAt: '2026-09-30T10:10:00.000Z', result: { score: 25, passed: false } });
    expect(onPassed).not.toHaveBeenCalled();
    expect(issueIfEligible).not.toHaveBeenCalled();
    const refused = await service.start('telc', 'B1', 'written').catch((e) => e);
    expect(refused).toMatchObject({ kind: 'bad_request', code: 'exam_cooldown', params: { retryAt: '2026-10-01T10:10:00.000Z' } });
  });

  it('shows the results page data once graded (Task 5): pass mark, focus points since the start, and the letter review', async () => {
    const { db, service, flush, advance } = setup();
    db.prepare("INSERT INTO error_log (user_id, source, category, wrong, \"right\", created_at) VALUES ('test-user', 'lesson', 'genitive', 'wegen dem', 'wegen des', '2026-09-29T10:00:00.000Z')").run();
    const view = await service.start('telc', 'B1', 'written');
    const lesen = await service.openPart(view.id, 'lesen-1');
    // Task 5: the run carries its part (title, instructions, replays) for the runner.
    expect(lesen.part).toMatchObject({ id: 'lesen-1', instructions: expect.any(String) });
    await service.submitPart(view.id, lesen.attemptId, rightAnswers('lesen-1'));
    const schreiben = await service.openPart(view.id, 'schreiben');
    await service.submitPart(view.id, schreiben.attemptId, letter());
    advance(10 * MIN);
    db.prepare("INSERT INTO error_log (user_id, source, category, wrong, \"right\", created_at) VALUES ('test-user', 'teil', 'adjective_endings', 'ein gute', 'eine gute', '2026-09-30T10:05:00.000Z')").run();
    await service.finish(view.id);
    await flush();
    const done = await service.get(view.id);
    expect(done.result).toMatchObject({ passed: false, passRatio: 0.6, passBy: 'block', retryAt: '2026-10-01T10:10:00.000Z' });
    // Parts under 60% in exam order, and the mistakes since the sitting started (not the older genitive one).
    expect(done.result!.focus!.weakParts.map((p) => p.partId)).toEqual(['lesen-2', 'lesen-3', 'sprachbausteine-1', 'sprachbausteine-2', 'hoeren-1', 'hoeren-2', 'hoeren-3', 'schreiben']);
    expect(done.result!.focus!.mistakes.map((m) => m.categoryId)).toEqual(['adjective_endings']);
    const letterPart = done.parts.find((p) => p.partId === 'schreiben')!;
    expect(letterPart.review).toMatchObject({ rubric: { criteria: expect.any(Array) }, result: { score: 21, letter: { points: 21 }, text: LETTER_TEXT } });
    expect(done.parts.find((p) => p.partId === 'lesen-1')!.review).toBeUndefined();
  });

  it('returns the running sitting on a second start, and refuses answers after the deadline', async () => {
    const { service, advance } = setup();
    const view = await service.start('telc', 'B1', 'written');
    expect((await service.start('telc', 'B1', 'written')).id).toBe(view.id);
    const run = await service.openPart(view.id, 'lesen-1');
    advance(150 * MIN + 1);
    await expect(service.submitPart(view.id, run.attemptId, rightAnswers('lesen-1'))).rejects.toMatchObject({ kind: 'bad_request', code: 'exam_deadline_passed' });
    await expect(service.openPart(view.id, 'lesen-2')).rejects.toMatchObject({ kind: 'bad_request', code: 'exam_deadline_passed' });
    await expect(service.finish(view.id)).rejects.toMatchObject({ kind: 'bad_request', code: 'exam_deadline_passed' });
  });

  it('takes a draft save up to 15 s past the deadline (I3), and closes the block only after that grace', async () => {
    const { service, advance, flush, attempt } = setup();
    const view = await service.start('telc', 'B1', 'written');
    const run = await service.openPart(view.id, 'lesen-1');
    advance(150 * MIN + 10);
    // Deadline + 10 s: the client's flush at zero is accepted, and the block is still open (not yet graded).
    await service.saveDraft(view.id, run.attemptId, rightAnswers('lesen-1'));
    expect((await service.get(view.id)).status).toBe('in_progress');
    advance(10);
    // Deadline + 20 s: refused, and the block is handed in at its deadline with the flushed draft.
    await expect(service.saveDraft(view.id, run.attemptId, rightAnswers('lesen-1'))).rejects.toMatchObject({ kind: 'bad_request', code: 'exam_deadline_passed' });
    const closed = await service.get(view.id);
    expect(closed).toMatchObject({ status: 'grading', finishedAt: '2026-09-30T12:30:00.000Z' });
    expect(attempt(run.attemptId)).toMatchObject({ score: 25 });
    await flush();
    expect((await service.get(view.id)).parts[0]).toMatchObject({ score: 25 });
  });

  it('refuses a draft that does not fit, a null matching item without "none" (S8), and an attempt of another sitting', async () => {
    const { service } = setup();
    const view = await service.start('telc', 'B1', 'written');
    const run = await service.openPart(view.id, 'lesen-1');
    await expect(service.saveDraft(view.id, run.attemptId, { type: 'matching', selected: [0] })).rejects.toMatchObject({ kind: 'bad_request' });
    await expect(service.saveDraft(view.id, run.attemptId, { type: 'matching', selected: [null, -1, -1, -1, -1] })).rejects.toMatchObject({ kind: 'bad_request' });
    await service.saveDraft(view.id, run.attemptId, { type: 'matching', selected: [-1, -1, -1, -1, -1] });
    // Reopening returns the same attempt with its draft.
    expect(await service.openPart(view.id, 'lesen-1')).toMatchObject({ attemptId: run.attemptId, draft: { selected: [-1, -1, -1, -1, -1] } });
    await expect(service.submitPart(view.id + 1, run.attemptId, rightAnswers('lesen-1'))).rejects.toMatchObject({ kind: 'not_found' });
  });
});

describe('starting a block', () => {
  it('refuses a locked level, a missing AI provider, and audio that cannot play', async () => {
    await expect(setup({ milestones: false }).service.start('telc', 'B1', 'written')).rejects.toMatchObject({ code: 'exam_locked' });
    await expect(setup({ provider: false }).service.start('telc', 'B1', 'written')).rejects.toMatchObject({ code: 'no_provider' });
    // B6: the chosen exam's listening sets need cached audio or the speech service.
    await expect(setup({ speechUp: false }).service.start('telc', 'B1', 'written')).rejects.toMatchObject({ code: 'audio_unavailable' });
    const cached = setup({ speechUp: false, cached: true });
    expect((await cached.service.start('telc', 'B1', 'written')).status).toBe('in_progress');
    await expect(setup({ speechUp: false, cached: true }).service.start('telc', 'B1', 'oral')).rejects.toMatchObject({ code: 'speech_unavailable' });
  });

  it('runs one block at a time', async () => {
    const { service } = setup();
    await service.start('telc', 'B1', 'written');
    await expect(service.start('telc', 'B1', 'oral')).rejects.toMatchObject({ kind: 'unavailable', code: 'exam_in_progress' });
  });

  it('generates an exam once when none is left, even for two starts at the same moment', async () => {
    const { db, service, generateExam } = setup();
    // Reject every bundled telc-b1 exam, however many there are, so none is left.
    db.prepare("UPDATE exams SET review_status = 'rejected' WHERE format_id = 'telc-b1' AND kind = 'reserved'").run();
    const [a, b] = await Promise.all([service.start('telc', 'B1', 'written'), service.start('telc', 'B1', 'written')]);
    expect(generateExam).toHaveBeenCalledTimes(1);
    expect(a.id).toBe(b.id);
    expect(a.examId).toBe('telc-b1__gtest1');
  });

  it('picks an exam not yet sat for the block after the cooldown, and refuses a passed block', async () => {
    const { db, service, flush, advance, generateExam } = setup();
    // Scoped to x1: the other bundled telc-b1 exams are rejected, so after x1 only a generated exam is left.
    db.prepare("UPDATE exams SET review_status = 'rejected' WHERE format_id = 'telc-b1' AND kind = 'reserved' AND id <> ?").run(EXAM);
    const first = await service.start('telc', 'B1', 'written');
    expect(first.examId).toBe(EXAM);
    await service.finish(first.id);
    await flush();
    advance(24 * 3600 + 1);
    const second = await service.start('telc', 'B1', 'written');
    expect(generateExam).toHaveBeenCalledTimes(1);
    expect(second.examId).toBe('telc-b1__gtest1');
    for (const p of second.parts.filter((x) => x.partId !== 'schreiben')) {
      const run = await service.openPart(second.id, p.partId);
      await service.submitPart(second.id, run.attemptId, rightAnswers(p.partId));
    }
    const run = await service.openPart(second.id, 'schreiben');
    await service.submitPart(second.id, run.attemptId, letter());
    await flush();
    expect((await service.get(second.id)).status).toBe('passed');
    await expect(service.start('telc', 'B1', 'written')).rejects.toMatchObject({ code: 'exam_passed' });
  });

  it('shows the node with its blocks', async () => {
    const { service } = setup();
    expect(await service.node('telc', 'B1')).toMatchObject({
      formatId: 'telc-b1',
      state: { status: 'open' },
      name: 'telc Deutsch B1',
      blocks: [
        { id: 'written', minutes: 150, prepMinutes: null, passRatio: 0.6, passBy: 'block' },
        { id: 'oral', minutes: 15, prepMinutes: 20, passRatio: 0.6, passBy: 'block' },
      ],
    });
  });
});

describe('level clearing (B1)', () => {
  const passWritten = async (s: ReturnType<typeof setup>) => {
    const view = await s.service.start('telc', 'B1', 'written');
    for (const partId of ['lesen-1', 'lesen-2', 'lesen-3', 'hoeren-1', 'hoeren-2']) {
      const run = await s.service.openPart(view.id, partId);
      await s.service.submitPart(view.id, run.attemptId, rightAnswers(partId));
    }
    const schreiben = await s.service.openPart(view.id, 'schreiben');
    await s.service.submitPart(view.id, schreiben.attemptId, letter());
    await s.service.finish(view.id);
    await s.flush();
    return s.service.get(view.id);
  };
  const level = (s: ReturnType<typeof setup>) => s.db.prepare('SELECT highest_unlocked_level AS l, unlock_notice_level AS n FROM profile').get();

  it('a block pass that completes the exam clears the level and unlocks the next one in all tracks', async () => {
    const s = setup({ realOnPassed: true });
    passLevelExam(s.db, testUser(s.db), 'telc', 'B1', ['oral']);
    // Final review Minor 5: the level is cleared, so the NaDoch! exam is open and the result page invites to it.
    expect(await passWritten(s)).toMatchObject({ status: 'passed', nadochOpen: true });
    expect(s.db.prepare('SELECT track, level FROM level_clearances').all()).toEqual([{ track: 'telc', level: 'B1' }]);
    expect(level(s)).toEqual({ l: 'B2', n: 'B2' });
  });

  it('a written pass alone, with the oral block not passed, does not clear the level', async () => {
    const s = setup({ realOnPassed: true });
    // The NaDoch! exam stays locked, so there is no invitation yet.
    expect(await passWritten(s)).toMatchObject({ status: 'passed', nadochOpen: false });
    expect(s.db.prepare('SELECT COUNT(*) AS n FROM level_clearances').get()).toEqual({ n: 0 });
    expect(level(s)).toEqual({ l: 'A1', n: null });
  });
});

describe('oral sitting', () => {
  it('prepares with notes, begins, runs the speaking parts and grades them', async () => {
    const { service, say, flush, generate, onPassed, attempt, clock } = setup({ spokenGrade: 'A' });
    const view = await service.start('telc', 'B1', 'oral');
    // S9: telc B1 prepares for 20 minutes, with every part's task sheet.
    expect(view).toMatchObject({ status: 'preparing', deadlineAt: '2026-09-30T10:20:00.000Z' });
    expect(view.sheets?.map((s) => s.partId)).toEqual(['sprechen-1', 'sprechen-2', 'sprechen-3']);
    await expect(service.openPart(view.id, 'sprechen-1')).rejects.toMatchObject({ kind: 'bad_request' });
    await service.saveNotes(view.id, 'Ideen: Kino, Picknick');
    const begun = await service.begin(view.id);
    // The spec's 2 h expiry, counted from the start.
    expect(begun).toMatchObject({ status: 'in_progress', notes: 'Ideen: Kino, Picknick', deadlineAt: '2026-09-30T12:00:00.000Z' });

    const ids: number[] = [];
    for (const partId of ['sprechen-1', 'sprechen-2', 'sprechen-3']) {
      const run = await service.openPart(view.id, partId);
      expect(run.spoken).toMatchObject({ state: 'student', turns: [{ speaker: 'examiner' }] });
      const turn = await service.spokenTurn(view.id, run.attemptId, await say(run.attemptId, 'Ich schlage vor, dass wir ins Kino gehen'));
      expect(turn.turns.at(-1)).toMatchObject({ speaker: 'partner' });
      const finished = await service.spokenFinish(view.id, run.attemptId);
      expect(finished.turns.at(-1)).toMatchObject({ speaker: 'examiner' });
      ids.push(run.attemptId);
    }
    expect(generate.mock.calls.filter(([r]) => r.systemPrompt.startsWith('You grade the speaking'))).toHaveLength(3);
    // The last part closes the block.
    expect((await service.get(view.id)).status).toBe('grading');
    await flush();
    const passed = await service.get(view.id);
    expect(passed).toMatchObject({ status: 'passed', result: { score: 75, maxScore: 75, passed: true } });
    // No focus points on a pass; each spoken part has its stored grade for the results page.
    expect(passed.result!.focus).toBeUndefined();
    expect(passed.parts[0].review).toMatchObject({ partnerName: expect.any(String), result: { spoken: { grade: { points: expect.any(Number) }, turns: [] } } });
    expect(onPassed).toHaveBeenCalled();
    for (const id of ids) expect(attempt(id)).toMatchObject({ score: expect.any(Number), finished_at: expect.any(String) });
    expect(clock().toISOString()).toBe('2026-09-30T10:00:00.000Z');
  });

  it('moves to the speaking parts when the preparation time is up, and closes untouched parts at 2 h with 0', async () => {
    const { service, say, flush, advance, generate } = setup();
    const view = await service.start('telc', 'B1', 'oral');
    advance(20 * MIN);
    expect((await service.get(view.id)).status).toBe('in_progress');
    const run = await service.openPart(view.id, 'sprechen-1');
    await service.spokenTurn(view.id, run.attemptId, await say(run.attemptId, 'Ich heiße Anna und komme aus Polen'));
    const silent = await service.openPart(view.id, 'sprechen-2');
    advance(100 * MIN);
    await expect(service.spokenTurn(view.id, silent.attemptId, await say(silent.attemptId, 'Hallo'))).rejects.toMatchObject({ code: 'exam_deadline_passed' });
    await flush();
    // Sprechen 1 graded (all A: 15), Sprechen 2 opened but silent (0, no AI call), Sprechen 3 never opened (0).
    expect(await service.get(view.id)).toMatchObject({ status: 'failed', result: { score: 15, maxScore: 75 } });
    expect(generate.mock.calls.filter(([r]) => r.systemPrompt.startsWith('You grade the speaking'))).toHaveLength(1);
  });

  it('refuses to start while the speech service is down', async () => {
    await expect(setup({ speechUp: false }).service.start('telc', 'B1', 'oral')).rejects.toMatchObject({ kind: 'unavailable', code: 'speech_unavailable' });
  });
});

describe('grading retries', () => {
  it('closes a sitting past its deadline without a read (the worker)', async () => {
    const { service, sweep, advance, sitting, tasks } = setup();
    const view = await service.start('telc', 'B1', 'written');
    advance(150 * MIN);
    // Within the draft grace the worker leaves it open.
    expect(sweep.close()).toBe(0);
    advance(15);
    expect(sweep.close()).toBe(1);
    expect(sitting(view.id).status).toBe('grading');
    expect(tasks).toHaveLength(1);
    expect(sweep.close()).toBe(0);
  });

  it('stays grading when the letter grading fails, retries on the back-off, then passes', async () => {
    const { service, sweep, flush, advance, sitting, state, notify } = setup({ letterFails: true });
    const view = await service.start('telc', 'B1', 'written');
    for (const p of view.parts.filter((x) => x.partId !== 'schreiben')) {
      const run = await service.openPart(view.id, p.partId);
      await service.submitPart(view.id, run.attemptId, rightAnswers(p.partId));
    }
    const run = await service.openPart(view.id, 'schreiben');
    await service.submitPart(view.id, run.attemptId, letter());
    await flush();
    expect(sitting(view.id)).toMatchObject({ status: 'grading', grading_attempts: 1, next_grading_at: '2026-09-30T10:01:00.000Z' });
    // Not due yet: nothing happens.
    await sweep.retry();
    expect(sitting(view.id).grading_attempts).toBe(1);
    advance(61);
    await sweep.retry();
    expect(sitting(view.id)).toMatchObject({ status: 'grading', grading_attempts: 2, next_grading_at: '2026-09-30T10:06:01.000Z' });
    state.letterFails = false;
    advance(5 * MIN);
    await sweep.retry();
    expect(await service.get(view.id)).toMatchObject({ status: 'passed', result: { score: 201 } });
    expect(notify.raise).not.toHaveBeenCalled();
    expect(notify.resolve).toHaveBeenCalledWith(`exam_grading:${view.id}`);
  });

  it('raises exam_grading_failed after the 5th failure and keeps retrying hourly', async () => {
    const { service, sweep, flush, advance, sitting, notify } = setup({ letterFails: true });
    const view = await service.start('telc', 'B1', 'written');
    const run = await service.openPart(view.id, 'schreiben');
    await service.submitPart(view.id, run.attemptId, letter());
    await service.finish(view.id);
    await flush();
    for (const wait of [1, 5, 15, 30]) {
      advance(wait * MIN);
      await sweep.retry();
    }
    expect(sitting(view.id)).toMatchObject({ status: 'grading', grading_attempts: 5 });
    expect(notify.raise).toHaveBeenCalledWith('exam_grading_failed', `exam_grading:${view.id}`, expect.any(String), expect.stringContaining(`sitting ${view.id}`));
    advance(60 * MIN);
    await sweep.retry();
    expect(sitting(view.id).grading_attempts).toBe(6);
    expect(notify.raise).toHaveBeenCalledTimes(1);
  });
});

// Fix round 1: oral grading always ends. The sweep keeps a grading sitting's clips for up to 48 h after the block,
// so a retry can grade from the transcripts; past that bound the sitting is graded with what exists.
describe('oral grading past the clip lifetime', () => {
  async function failedOral(s: ReturnType<typeof setup>) {
    s.state.spokenFails = true;
    const view = await s.service.start('telc', 'B1', 'oral');
    await s.service.begin(view.id);
    const run = await s.service.openPart(view.id, 'sprechen-1');
    await s.service.spokenTurn(view.id, run.attemptId, await s.say(run.attemptId, 'Ich heiße Anna und komme aus Polen'));
    await s.service.spokenFinish(view.id, run.attemptId);
    await s.service.finish(view.id);
    await s.flush();
    expect(s.sitting(view.id)).toMatchObject({ status: 'grading', grading_attempts: 1 });
    return { id: view.id, attemptId: run.attemptId };
  }
  const clipCount = (s: ReturnType<typeof setup>, attemptId: number) =>
    (s.db.prepare('SELECT COUNT(*) AS n FROM speech_clips WHERE scope = ?').get(`teil:${attemptId}`) as { n: number }).n;

  it('the 6 h sweep spares the clips while grading is pending, and the retry grades from the transcripts', async () => {
    const s = setup();
    const { id, attemptId } = await failedOral(s);
    const before = clipCount(s, attemptId);
    expect(before).toBeGreaterThan(1);
    s.advance(7 * 3600);
    createSpeechClipMaintenance(s.db, { dir: s.clipsDir, now: s.clock }).cleanupOlderThan(6);
    expect(clipCount(s, attemptId)).toBe(before);
    s.state.spokenFails = false;
    await s.sweep.retry();
    // Sprechen 1 all A (15) from its stored transcripts; the other two parts never opened.
    expect(await s.service.get(id)).toMatchObject({ status: 'failed', result: { score: 15, maxScore: 75 } });
    expect(clipCount(s, attemptId)).toBe(0);
    expect(s.notify.info).not.toHaveBeenCalledWith('exam_grading_failed', expect.anything(), expect.anything());
  });

  it('after 48 h the clips are swept and the part is graded with what exists (nothing: 0), and the admin is told', async () => {
    const s = setup();
    const { id, attemptId } = await failedOral(s);
    s.advance(48 * 3600 + 1);
    createSpeechClipMaintenance(s.db, { dir: s.clipsDir, now: s.clock }).cleanupOlderThan(6);
    expect(clipCount(s, attemptId)).toBe(0);
    s.state.spokenFails = false;
    const grading = s.generate.mock.calls.length;
    await s.sweep.retry();
    expect(await s.service.get(id)).toMatchObject({ status: 'failed', result: { score: 0 } });
    // No student turn survives, so no AI call: the allowEmpty path.
    expect(s.generate.mock.calls.length).toBe(grading);
    expect(s.notify.info).toHaveBeenCalledWith('exam_grading_failed', 'Exam graded late', expect.stringContaining(`sitting ${id}`));
  });

  it('after 48 h a part whose AI grading still fails scores 0, so the sitting ends', async () => {
    const s = setup();
    const { id, attemptId } = await failedOral(s);
    s.advance(48 * 3600 + 1);
    await s.sweep.retry();
    expect(await s.service.get(id)).toMatchObject({ status: 'failed', result: { score: 0 } });
    expect(JSON.parse(s.attempt(attemptId).result).summary.en).toContain('could not be graded in time');
    // The level is free again: after the cooldown the oral block can start.
    s.advance(24 * 3600);
    s.state.spokenFails = false;
    expect((await s.service.start('telc', 'B1', 'oral')).status).toBe('preparing');
  });

  // Final review I3: the 48 h bound is for spoken parts only (their clips expire). A letter's text is kept, so
  // it retries hourly and is never scored 0 because the AI was unavailable.
  it('a letter whose grading keeps failing stays grading past 48 h, retries hourly, then grades', async () => {
    const s = setup({ letterFails: true });
    const view = await s.service.start('telc', 'B1', 'written');
    const run = await s.service.openPart(view.id, 'schreiben');
    await s.service.submitPart(view.id, run.attemptId, letter());
    await s.service.finish(view.id);
    await s.flush();
    s.advance(48 * 3600 + 1);
    await s.sweep.retry();
    expect(s.sitting(view.id)).toMatchObject({ status: 'grading', score: null });
    expect(s.attempt(run.attemptId).finished_at).toBeNull();
    s.advance(60 * MIN);
    s.state.letterFails = false;
    await s.sweep.retry();
    expect(s.attempt(run.attemptId).score).toBeGreaterThan(0);
    expect(s.sitting(view.id).status).not.toBe('grading');
    expect(s.notify.info).not.toHaveBeenCalledWith('exam_grading_failed', 'Exam graded late', expect.anything());
  });
});

// Final review Minor 1: the level clearing and the certificate run before the notifications, and a notifier that
// throws or hangs cannot skip them.
describe('passing with a broken notifier', () => {
  it('clears the level and issues the certificate even when the notifier throws', async () => {
    const s = setup();
    s.notify.resolve.mockImplementation(async () => {
      throw new Error('smtp down');
    });
    const view = await s.service.start('telc', 'B1', 'written');
    for (const p of view.parts) {
      const run = await s.service.openPart(view.id, p.partId);
      await s.service.submitPart(view.id, run.attemptId, p.partId === 'schreiben' ? letter() : rightAnswers(p.partId));
    }
    await s.flush();
    expect(s.sitting(view.id).status).toBe('passed');
    expect(s.onPassed).toHaveBeenCalledWith(expect.objectContaining({ id: 'telc-b1' }));
    expect(s.issueIfEligible).toHaveBeenCalledWith('telc', 'B1');
    expect(s.onPassed.mock.invocationCallOrder[0]).toBeLessThan(s.notify.resolve.mock.invocationCallOrder[0]);
  });
});
