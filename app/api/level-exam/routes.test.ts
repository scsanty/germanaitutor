// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
vi.mock('@/lib/auth/session', async () => (await import('@/test/session')).sessionModuleMock());
import { signInAs } from '@/test/session';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

vi.mock('@/lib/services/aiService', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/services/aiService')>()),
  generateWithActiveProvider: vi.fn(async () => ({ ok: false, error: 'No provider', code: 'no_provider' })),
}));

import { getDb, closeDb } from '@/lib/db/client';
import { createExamContentService } from '@/lib/services/examContentService';
import { sharedSpeechAvailability } from '@/lib/speech/speechAvailability';
import { getSpeechUrl } from '@/lib/speech/speechProvider';
import { GET as getNode, POST as startBlock } from './[track]/[level]/route';
import { GET as getSitting } from './sittings/[id]/route';
import { POST as postPart, PUT as putDraft } from './sittings/[id]/part/route';
import { PUT as putNotes } from './sittings/[id]/notes/route';
import { POST as begin } from './sittings/[id]/begin/route';
import { POST as finish } from './sittings/[id]/finish/route';
import { POST as practiceSubmit } from '../exam-practice/submit/route';
import { testUser } from '@/test/users';

const req = (method: string, body?: unknown) => new Request('http://localhost', { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const nodeCtx = (track: string, level: string) => ({ params: Promise.resolve({ track, level }) });
const ctx = (id: number | string) => ({ params: Promise.resolve({ id: String(id) }) });
const start = (block: unknown, track = 'telc', level = 'B1') => startBlock(req('POST', { block }), nodeCtx(track, level));

function seed(milestones = true) {
  const db = getDb();
  testUser(db);
  if (milestones) {
    db.exec(`
      INSERT INTO milestones (id, track, level, title, difficulty_rank) VALUES ('t-b1-m1', 'telc', 'B1', 'B1 basics', 1);
      INSERT INTO lessons (id, track, source_level, skill, title) VALUES ('t-b1-l1', 'telc', 'B1', 'grammar', 'Lesson');
      INSERT INTO lesson_placements (lesson_id, milestone_id) VALUES ('t-b1-l1', 't-b1-m1');
      INSERT INTO lesson_completions (user_id, lesson_id, completed_at) VALUES ('test-user', 't-b1-l1', '2026-09-01T00:00:00.000Z');
    `);
  }
  db.exec("INSERT INTO provider_connections (user_id, provider_type, selected_model, is_active, last_validated_status) VALUES ('test-user', 'anthropic', 'm', 1, 'valid')");
  createExamContentService(db, { userId: null }).loadBundled();
  return db;
}

describe('/api/level-exam', () => {
  beforeEach(() => {
    process.env.GAIT_DATA_DIR = mkdtempSync(join(tmpdir(), 'gait-level-exam-'));
    signInAs(getDb());
    // The speech service is up for these tests, without any network call.
    sharedSpeechAvailability().record(getSpeechUrl(getDb()), true);
  });

  afterEach(async () => {
    // Let any background grading settle before the database closes.
    await new Promise((r) => setTimeout(r, 20));
    closeDb();
    sharedSpeechAvailability().clear();
    delete process.env.GAIT_DATA_DIR;
  });

  it('GET shows the node and its blocks, and refuses an unknown track or a lower-case level', async () => {
    seed();
    const res = await getNode(req('GET'), nodeCtx('telc', 'B1'));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ formatId: 'telc-b1', state: { status: 'open' }, blocks: [{ id: 'written' }, { id: 'oral', prepMinutes: 20 }] });
    expect((await getNode(req('GET'), nodeCtx('telc', 'b1'))).status).toBe(400);
    expect((await getNode(req('GET'), nodeCtx('ielts', 'B1'))).status).toBe(400);
  });

  it('POST starts a block once, refuses a bad block, and runs one block at a time', async () => {
    seed();
    expect((await start('both')).status).toBe(400);
    const first = await start('written');
    expect(first.status).toBe(200);
    const sitting = await first.json();
    expect(sitting).toMatchObject({ status: 'in_progress', block: 'written', examId: 'telc-b1__x1' });
    expect((await (await start('written')).json()).id).toBe(sitting.id);
    const oral = await start('oral');
    expect(oral.status).toBe(409);
    expect(await oral.json()).toMatchObject({ code: 'exam_in_progress' });
  });

  it('refuses a locked exam (409) and a block cooling down (400 with retryAt)', async () => {
    seed(false);
    expect(await (await start('written')).json()).toMatchObject({ code: 'exam_locked' });
    closeDb();
    process.env.GAIT_DATA_DIR = mkdtempSync(join(tmpdir(), 'gait-level-exam-'));
    const db = seed();
    const finishedAt = new Date(Date.now() - 3600_000).toISOString();
    db.prepare("INSERT INTO exam_sittings (user_id, exam_id, format_id, block, status, started_at, finished_at, score, max_score) VALUES ('test-user', 'telc-b1__x1', 'telc-b1', 'written', 'failed', ?, ?, 10, 225)").run(finishedAt, finishedAt);
    const res = await start('written');
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: 'exam_cooldown', params: { retryAt: new Date(Date.parse(finishedAt) + 24 * 3600_000).toISOString() } });
  });

  it("review I1: a second user's start neither sees nor is blocked by another user's open sitting", async () => {
    seed();
    const anna = await (await start('written')).json();
    await putNotes(req('PUT', { notes: 'anna-secret-notes' }), ctx(anna.id)).catch(() => undefined);
    signInAs(getDb(), { id: 'ben' });
    getDb().exec("INSERT INTO provider_connections (user_id, provider_type, selected_model, is_active, last_validated_status) VALUES ('ben', 'anthropic', 'm', 1, 'valid')");
    // Task 6: Ben's own lessons are done too (Anna's completions don't open his exam).
    getDb().exec("INSERT INTO lesson_completions (user_id, lesson_id, completed_at) VALUES ('ben', 't-b1-l1', '2026-09-01T00:00:00.000Z')");
    const res = await start('written');
    expect(res.status).toBe(200);
    const ben = await res.json();
    expect(ben.id).not.toBe(anna.id);
    expect(JSON.stringify(ben)).not.toContain('anna-secret-notes');
    expect(getDb().prepare('SELECT id, user_id, status FROM exam_sittings ORDER BY id').all()).toEqual([
      { id: anna.id, user_id: 'test-user', status: 'in_progress' },
      { id: ben.id, user_id: 'ben', status: 'in_progress' },
    ]);
    // Each user's second start returns their own running sitting.
    expect((await (await start('written')).json()).id).toBe(ben.id);
    signInAs(getDb());
    expect((await (await start('written')).json()).id).toBe(anna.id);
  });

  it("answers 404 for another user's sitting, never 403 (plan-7 carry, B3)", async () => {
    seed();
    const { id } = await (await start('written')).json();
    signInAs(getDb(), { id: 'ben' });
    expect((await getSitting(req('GET'), ctx(id))).status).toBe(404);
    expect((await finish(req('POST'), ctx(id))).status).toBe(404);
    expect((await putNotes(req('PUT', { notes: 'x' }), ctx(id))).status).toBe(404);
    expect(getDb().prepare('SELECT status FROM exam_sittings WHERE id = ?').get(id)).toEqual({ status: 'in_progress' });
  });

  it('opens a part, saves its draft, submits it, finishes early; practice never touches the exam attempt', async () => {
    seed();
    const { id } = await (await start('written')).json();
    const opened = await postPart(req('POST', { partId: 'lesen-1' }), ctx(id));
    expect(opened.status).toBe(200);
    const { attemptId } = await opened.json();
    const draft = { type: 'matching', selected: [0, -1, -1, -1, -1] };
    expect((await putDraft(req('PUT', { attemptId, draft }), ctx(id))).status).toBe(200);
    expect((await putDraft(req('PUT', { attemptId, draft: { type: 'matching' } }), ctx(id))).status).toBe(400);
    expect((await practiceSubmit(req('POST', { attemptId, answers: draft }))).status).toBe(404);
    const submitted = await postPart(req('POST', { attemptId, answers: draft }), ctx(id));
    expect((await submitted.json()).parts[0]).toMatchObject({ partId: 'lesen-1', submitted: true, score: null });
    expect((await postPart(req('POST', { attemptId, answers: draft }), ctx(id))).status).toBe(400);
    expect(await (await finish(req('POST'), ctx(id))).json()).toMatchObject({ status: 'grading' });
    expect((await getSitting(req('GET'), ctx(id))).status).toBe(200);
    expect((await getSitting(req('GET'), ctx('abc'))).status).toBe(400);
    expect((await getSitting(req('GET'), ctx(999))).status).toBe(404);
  });

  it('runs the oral preparation: notes, then begin', async () => {
    seed();
    const { id, status } = await (await start('oral')).json();
    expect(status).toBe('preparing');
    expect(await (await putNotes(req('PUT', { notes: 'Ideen' }), ctx(id))).json()).toEqual({ notes: 'Ideen' });
    expect((await putNotes(req('PUT', { notes: 5 }), ctx(id))).status).toBe(400);
    expect(await (await begin(req('POST'), ctx(id))).json()).toMatchObject({ status: 'in_progress', notes: 'Ideen' });
  });
});
