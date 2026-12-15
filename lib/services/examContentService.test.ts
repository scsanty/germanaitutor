// @vitest-environment node
import { afterEach, describe, it, expect, vi } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDbClient } from '../db/client';
import { readFormat } from '../exam/formats';
import type { ExamFile } from '../levelExam/examFiles';
import { createExamContentService, ExamContentError } from './examContentService';
import { createTeilSetService } from './teilSetService';
import { testUser } from '@/test/users';

const REAL_DIR = join(process.cwd(), 'data', 'exams');
const X1: ExamFile = JSON.parse(readFileSync(join(REAL_DIR, 'telc-b1', 'telc-b1__x1.json'), 'utf8'));
const FORMAT = readFormat('telc-b1')!;
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const tempDir = (prefix: string) => {
  const d = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(d);
  return d;
};

// An exams folder holding the given files (telc-b1 only).
function examsDir(...files: ExamFile[]): string {
  const dir = tempDir('exams-');
  mkdirSync(join(dir, 'telc-b1'));
  for (const f of files) writeFileSync(join(dir, 'telc-b1', `${f.examId}.json`), JSON.stringify(f));
  return dir;
}

// A mocked AI that answers each part's prompt with that part's x1 set (found by the part's German title).
function replyByPart(failFirst: string[] = []) {
  const failures = new Set(failFirst);
  return vi.fn(async (req: { systemPrompt: string }) => {
    const part = FORMAT.parts.find((p) => req.systemPrompt.includes(`"${p.title.de}"`))!;
    if (failures.delete(part.id)) return { ok: true as const, text: 'not json' };
    const set = X1.parts[part.id];
    return { ok: true as const, text: JSON.stringify({ content: set.content, explanations: set.explanations }) };
  });
}

function setup(opts: { dir?: string; generate?: ReturnType<typeof replyByPart> } = {}) {
  const db = createDbClient(':memory:');
  testUser(db);
  const notify = { info: vi.fn(async () => {}) };
  const generate = opts.generate ?? replyByPart();
  let clock = 0;
  const service = createExamContentService(db, { userId: testUser(db),
    examsDir: opts.dir ?? REAL_DIR,
    generate,
    notify,
    now: () => new Date(Date.UTC(2026, 11, 2, 10, 0, clock++)),
  });
  return { db, service, notify, generate };
}

const examRow = (db: ReturnType<typeof createDbClient>, id: string) =>
  db.prepare('SELECT kind, review_status, version, source FROM exams WHERE id = ?').get(id) as
    | { kind: string; review_status: string; version: string; source: string }
    | undefined;
const setsOf = (db: ReturnType<typeof createDbClient>, examId: string) =>
  db.prepare('SELECT id, part_id, status, content FROM teil_sets WHERE exam_id = ? ORDER BY id').all(examId) as {
    id: string;
    part_id: string;
    status: string;
    content: string;
  }[];
const allPartIds = FORMAT.parts.map((p) => p.id).sort();

describe('examContentService.loadBundled', () => {
  it('makes the telc B1 x1 exam reserved and approved, with one reserved set per part', () => {
    const { db, service } = setup();
    service.loadBundled();
    expect(examRow(db, 'telc-b1__x1')).toEqual({ kind: 'reserved', review_status: 'approved', version: X1.version, source: 'bundled' });
    const sets = setsOf(db, 'telc-b1__x1');
    expect(sets.map((s) => s.part_id).sort()).toEqual(allPartIds);
    for (const s of sets) {
      expect(s.status).toBe('reserved');
      expect(s.id).toBe(`telc-b1__x1__${s.part_id}`);
    }
  });

  it('queues the audio of every listening part (B6)', () => {
    const { db, service } = setup();
    service.loadBundled();
    const listening = FORMAT.parts.filter((p) => p.taskType === 'audio_questions');
    const jobs = db.prepare('SELECT transcript FROM audio_jobs').all() as { transcript: string }[];
    for (const p of listening) {
      expect(jobs.map((j) => j.transcript)).toContain((X1.parts[p.id].content as { transcript: string }).transcript);
    }
  });

  it('loads once per file version, and never overwrites an uploaded replacement (S2)', () => {
    // Pinned versions, independent of the bundled file's own version.
    const v1 = { ...clone(X1), version: '1' };
    const dir = examsDir(v1);
    const { db, service } = setup({ dir });
    service.loadBundled();
    db.prepare("UPDATE teil_sets SET content = '{}' WHERE id = 'telc-b1__x1__lesen-1'").run();
    service.loadBundled();
    expect(setsOf(db, 'telc-b1__x1').find((s) => s.part_id === 'lesen-1')!.content).toBe('{}');

    writeFileSync(join(dir, 'telc-b1', 'telc-b1__x1.json'), JSON.stringify({ ...v1, version: '2' }));
    service.loadBundled();
    expect(examRow(db, 'telc-b1__x1')!.version).toBe('2');
    expect(JSON.parse(setsOf(db, 'telc-b1__x1').find((s) => s.part_id === 'lesen-1')!.content)).toEqual(X1.parts['lesen-1']);

    db.prepare("UPDATE exams SET source = 'uploaded' WHERE id = 'telc-b1__x1'").run();
    db.prepare("UPDATE teil_sets SET content = '{}' WHERE id = 'telc-b1__x1__lesen-1'").run();
    writeFileSync(join(dir, 'telc-b1', 'telc-b1__x1.json'), JSON.stringify({ ...v1, version: '3' }));
    service.loadBundled();
    expect(examRow(db, 'telc-b1__x1')).toMatchObject({ version: '2', source: 'uploaded' });
    expect(setsOf(db, 'telc-b1__x1').find((s) => s.part_id === 'lesen-1')!.content).toBe('{}');
  });

  // Final review Minor 6: a version bump never changes the content of an exam a sitting is using; it waits for
  // the next load after that sitting is graded.
  it('defers a version bump while a sitting on the exam is open or grading', () => {
    const v1 = { ...clone(X1), version: '1' };
    const dir = examsDir(v1);
    const { db, service } = setup({ dir });
    service.loadBundled();
    db.prepare("UPDATE teil_sets SET content = '{}' WHERE id = 'telc-b1__x1__lesen-1'").run();
    const sitting = db
      .prepare("INSERT INTO exam_sittings (user_id, exam_id, format_id, block, status, started_at) VALUES ('test-user', 'telc-b1__x1', 'telc-b1', 'written', 'in_progress', 'now')")
      .run().lastInsertRowid;
    writeFileSync(join(dir, 'telc-b1', 'telc-b1__x1.json'), JSON.stringify({ ...v1, version: '2' }));
    for (const status of ['in_progress', 'grading']) {
      db.prepare('UPDATE exam_sittings SET status = ? WHERE id = ?').run(status, sitting);
      service.loadBundled();
      expect(examRow(db, 'telc-b1__x1')!.version).toBe('1');
      expect(setsOf(db, 'telc-b1__x1').find((s) => s.part_id === 'lesen-1')!.content).toBe('{}');
    }
    db.prepare("UPDATE exam_sittings SET status = 'passed' WHERE id = ?").run(sitting);
    service.loadBundled();
    expect(examRow(db, 'telc-b1__x1')!.version).toBe('2');
    expect(JSON.parse(setsOf(db, 'telc-b1__x1').find((s) => s.part_id === 'lesen-1')!.content)).toEqual(X1.parts['lesen-1']);
  });

  it('restores a bundled exam whose sets went missing, even at the same version', () => {
    const { db, service } = setup();
    service.loadBundled();
    db.prepare("DELETE FROM teil_sets WHERE id = 'telc-b1__x1__hoeren-2'").run();
    service.loadBundled();
    expect(setsOf(db, 'telc-b1__x1').map((s) => s.part_id).sort()).toEqual(allPartIds);
  });

  it('never takes over a set id that belongs to something else', () => {
    const { db, service } = setup();
    db.prepare(
      "INSERT INTO teil_sets (id, format_id, part_id, status, content, created_at) VALUES ('telc-b1__x1__lesen-1', 'telc-b1', 'lesen-1', 'approved', '{}', '2026-12-01')"
    ).run();
    expect(() => service.loadBundled()).toThrow(/telc-b1__x1__lesen-1 is already used/);
    expect(db.prepare('SELECT COUNT(*) AS n FROM exams').get()).toEqual({ n: 0 });
  });

  it('refuses an invalid bundled file, naming it, before writing anything', () => {
    const bad = clone(X1);
    delete bad.parts['schreiben'];
    const { db, service } = setup({ dir: examsDir(clone(X1), { ...bad, examId: 'telc-b1__x2' }) });
    expect(() => service.loadBundled()).toThrow(/telc-b1\/telc-b1__x2\.json[\s\S]*missing part schreiben/);
    expect(db.prepare('SELECT COUNT(*) AS n FROM exams').get()).toEqual({ n: 0 });
  });

  it('is part of the bundled seeds', async () => {
    const { loadBundledSeeds } = await import('./bundledSeeds');
    const db = createDbClient(':memory:');
    testUser(db);
    loadBundledSeeds(db);
    expect(examRow(db, 'telc-b1__x1')?.kind).toBe('reserved');
  });
});

describe('exam sets never reach practice (B5)', () => {
  it("Reading's pickForPractice never returns reserved or generated exam sets", async () => {
    // Scoped to x1 alone, so the count does not depend on how many telc-b1 exams are bundled.
    const { db, service } = setup({ dir: examsDir(X1) });
    service.loadBundled();
    await service.generateExam('telc-b1');
    expect((db.prepare("SELECT COUNT(DISTINCT exam_id) AS n FROM teil_sets WHERE status = 'reserved' AND exam_id LIKE 'telc-b1__%'").get() as { n: number }).n).toBe(2);
    // No practice sets loaded and no AI: the only sets of the part are exam sets.
    const practice = createTeilSetService(db, { userId: testUser(db), setsDir: tempDir('no-sets-'), generate: async () => ({ ok: false, error: 'off' }) });
    for (const partId of ['lesen-1', 'lesen-2', 'lesen-3']) {
      await expect(practice.pickForPractice('telc-b1', partId)).rejects.toMatchObject({ kind: 'unavailable' });
    }
  });
});

describe('examContentService.generateExam', () => {
  it('creates a generated, unreviewed exam with one reserved set per part, and tells the admin', async () => {
    const { db, service, notify, generate } = setup();
    const id = await service.generateExam('telc-b1');
    expect(id).toMatch(/^telc-b1__g[0-9a-f]+$/);
    expect(examRow(db, id)).toEqual({ kind: 'generated', review_status: 'unreviewed', version: '1', source: 'generated' });
    const sets = setsOf(db, id);
    expect(sets.map((s) => s.part_id).sort()).toEqual(allPartIds);
    expect(sets.every((s) => s.status === 'reserved' && s.id === `${id}__${s.part_id}`)).toBe(true);
    expect(generate).toHaveBeenCalledTimes(FORMAT.parts.length);
    expect(notify.info).toHaveBeenCalledWith('pool_items', 'New exam to review', expect.any(String));
  });

  it('retries a failed part once (S12)', async () => {
    const generate = replyByPart(['hoeren-2']);
    const { db, service } = setup({ generate });
    const id = await service.generateExam('telc-b1');
    expect(generate).toHaveBeenCalledTimes(FORMAT.parts.length + 1);
    expect(setsOf(db, id)).toHaveLength(FORMAT.parts.length);
  });

  it('writes nothing when a part fails twice (S12)', async () => {
    const generate = replyByPart(['schreiben']);
    const second = vi.fn(async () => ({ ok: false as const, error: 'down' }));
    const { db, service, notify } = setup({ generate: vi.fn(async (req) => (req.systemPrompt.includes('"Schriftlicher Ausdruck"') ? second() : generate(req))) as never });
    const err = await service.generateExam('telc-b1').catch((e) => e);
    expect(err).toBeInstanceOf(ExamContentError);
    expect(err.code).toBe('exam_generation_failed');
    expect(second).toHaveBeenCalledTimes(2);
    expect(db.prepare('SELECT COUNT(*) AS n FROM exams').get()).toEqual({ n: 0 });
    expect(db.prepare('SELECT COUNT(*) AS n FROM teil_sets').get()).toEqual({ n: 0 });
    expect(notify.info).not.toHaveBeenCalled();
  });

  it('runs at most three part calls at once (S12)', async () => {
    let running = 0;
    let peak = 0;
    const inner = replyByPart();
    const generate = vi.fn(async (req: { systemPrompt: string }) => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, 2));
      running -= 1;
      return inner(req);
    });
    const { service } = setup({ generate: generate as never });
    await service.generateExam('telc-b1');
    expect(peak).toBe(3);
  });

  it('refuses an unknown format', async () => {
    const { service } = setup();
    await expect(service.generateExam('telc-b9')).rejects.toMatchObject({ kind: 'not_found' });
  });
});

describe('examContentService admin calls', () => {
  it('lists the exams of a format with their sittings', async () => {
    const { db, service } = setup({ dir: examsDir(X1) });
    service.loadBundled();
    const gen = await service.generateExam('telc-b1');
    db.prepare(
      "INSERT INTO exam_sittings (user_id, exam_id, format_id, block, status, started_at) VALUES ('test-user', 'telc-b1__x1', 'telc-b1', 'written', 'failed', '2026-12-01T10:00:00.000Z')"
    ).run();
    const list = service.list('telc-b1');
    expect(list.map((e) => e.id)).toEqual(['telc-b1__x1', gen]);
    expect(list[0]).toMatchObject({ formatId: 'telc-b1', kind: 'reserved', reviewStatus: 'approved', source: 'bundled', sittings: 1, partIds: allPartIds });
    expect(list[1]).toMatchObject({ kind: 'generated', reviewStatus: 'unreviewed', sittings: 0 });
    expect(service.list('telc-b2')).toEqual([]);
  });

  it('sets the review on the exam only; its sets stay reserved', async () => {
    const { db, service } = setup();
    const id = await service.generateExam('telc-b1');
    service.setReview(id, 'rejected');
    expect(examRow(db, id)!.review_status).toBe('rejected');
    expect(setsOf(db, id).every((s) => s.status === 'reserved')).toBe(true);
    service.setReview(id, 'approved');
    expect(examRow(db, id)!.review_status).toBe('approved');
    expect(() => service.setReview(id, 'reserved')).toThrow(ExamContentError);
    expect(() => service.setReview('telc-b1__x9', 'approved')).toThrow(/not found/i);
  });

  it('exports an exam as a file that uploads back unchanged', () => {
    const { db, service } = setup();
    service.loadBundled();
    const file = service.exportExam('telc-b1__x1');
    expect(file).toEqual(X1);
    expect(service.uploadExam(file)).toEqual({ examId: 'telc-b1__x1', created: false });
    expect(examRow(db, 'telc-b1__x1')).toMatchObject({ kind: 'reserved', source: 'uploaded' });
    expect(() => service.exportExam('nope')).toThrow(/not found/i);
  });

  it('rejects an upload missing a part, naming the part, and changes nothing', () => {
    const { db, service } = setup();
    service.loadBundled();
    const file = clone(X1);
    delete file.parts['hoeren-3'];
    (file.parts['lesen-1'].content as { items: string[] }).items[0] = 'Geändert';
    expect(() => service.uploadExam(file)).toThrow(/missing part hoeren-3/);
    expect(JSON.parse(setsOf(db, 'telc-b1__x1').find((s) => s.part_id === 'lesen-1')!.content)).toEqual(X1.parts['lesen-1']);
    expect(examRow(db, 'telc-b1__x1')!.source).toBe('bundled');
  });

  it('uploads a new generated-style exam as an approved one, with reserved sets and queued audio', () => {
    const { db, service } = setup();
    const file = { ...clone(X1), examId: 'telc-b1__gabc12345', version: '4' };
    expect(service.uploadExam(file)).toEqual({ examId: 'telc-b1__gabc12345', created: true });
    expect(examRow(db, 'telc-b1__gabc12345')).toEqual({ kind: 'generated', review_status: 'approved', version: '4', source: 'uploaded' });
    expect(setsOf(db, 'telc-b1__gabc12345').every((s) => s.status === 'reserved')).toBe(true);
    expect((db.prepare('SELECT COUNT(*) AS n FROM audio_jobs').get() as { n: number }).n).toBe(3);
  });

  // Task 9: an upload may replace a reserved exam but never add one (2 per format).
  it('refuses a new reserved exam id, and changes nothing', () => {
    // Only x1 is bundled here, so x2 counts as a new reserved id.
    const { db, service } = setup({ dir: examsDir(X1) });
    service.loadBundled();
    for (const examId of ['telc-b1__x2', 'telc-b1__x9', 'telc-b1__mine']) {
      expect(() => service.uploadExam({ ...clone(X1), examId })).toThrow(/replace an existing reserved exam/);
      expect(examRow(db, examId)).toBeUndefined();
      expect(setsOf(db, examId)).toEqual([]);
    }
  });

  it('bumps the version when an upload replaces an exam', () => {
    const { db, service } = setup();
    service.loadBundled();
    const v = Number(X1.version);
    service.uploadExam(service.exportExam('telc-b1__x1'));
    expect(examRow(db, 'telc-b1__x1')!.version).toBe(String(v + 1));
    service.uploadExam({ ...service.exportExam('telc-b1__x1'), version: String(v + 5) });
    expect(examRow(db, 'telc-b1__x1')!.version).toBe(String(v + 5));
    service.uploadExam({ ...service.exportExam('telc-b1__x1'), version: '1' });
    expect(examRow(db, 'telc-b1__x1')!.version).toBe(String(v + 6));
  });

  // Task 9: generation runs the same checks as an upload, so a downloaded generated exam uploads back.
  it('treats a generated part failing the exam file checks as a failed reply, and its download uploads back', async () => {
    const good = replyByPart();
    let broken = 0;
    const generate = vi.fn(async (req: { systemPrompt: string }) => {
      const reply = await good(req);
      if (!req.systemPrompt.includes('"Hörverstehen Teil 1"') || broken++ > 0) return reply;
      const set = JSON.parse(reply.text);
      for (const q of set.content.questions) delete q.evidence;
      return { ok: true as const, text: JSON.stringify(set) };
    });
    const { db, service } = setup({ generate: generate as never });
    const id = await service.generateExam('telc-b1');
    expect(generate).toHaveBeenCalledTimes(FORMAT.parts.length + 1);
    expect(service.uploadExam(service.exportExam(id))).toEqual({ examId: id, created: false });
    expect(examRow(db, id)).toMatchObject({ kind: 'generated', review_status: 'unreviewed', source: 'uploaded' });
  });

  it('refuses an upload of an unknown format or a malformed file', () => {
    const { service } = setup();
    expect(() => service.uploadExam({ ...clone(X1), formatId: 'telc-b9' })).toThrow(/unknown exam format/i);
    expect(() => service.uploadExam(null as unknown as ExamFile)).toThrow(ExamContentError);
  });
});
