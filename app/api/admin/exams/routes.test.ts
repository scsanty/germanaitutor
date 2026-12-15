// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { getDb, closeDb } from '@/lib/db/client';
import { createExamContent, type ExamSummary } from '@/lib/services/examContentService';
import type { ExamFile } from '@/lib/levelExam/examFiles';

vi.mock('@/lib/auth/session', async () => (await import('@/test/session')).sessionModuleMock());
import { mockSignedIn, mockSignedOut, TEST_ADMIN } from '@/test/session';
import { testUser } from '@/test/users';
import { GET as list, PUT as upload } from './route';
import { GET as view, PATCH as review } from './[id]/route';
import { GET as exportExam } from './[id]/export/route';
import { GET as certificates } from './certificates/route';

const X1 = 'telc-b1__x1';
const LIST_URL = 'http://localhost/api/admin/exams?formatId=telc-b1';
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const json = (method: string, body: unknown) => new Request('http://localhost', { method, body: JSON.stringify(body) });
const exportUrl = (format: string) => new Request(`http://localhost/api/admin/exams/${X1}/export?format=${format}`);

async function rows(): Promise<ExamSummary[]> {
  return (await list(new Request(LIST_URL))).json();
}

describe('/api/admin/exams', () => {
  let prev: string | undefined;
  beforeEach(() => {
    prev = process.env.GAIT_DATA_DIR;
    process.env.GAIT_DATA_DIR = mkdtempSync(join(tmpdir(), 'gait-admin-exams-'));
    mockSignedIn(TEST_ADMIN);
    createExamContent(getDb()).loadBundled();
  });

  afterEach(() => {
    closeDb();
    if (prev === undefined) delete process.env.GAIT_DATA_DIR;
    else process.env.GAIT_DATA_DIR = prev;
  });

  it('returns 401 without an admin session', async () => {
    mockSignedOut();
    expect((await list(new Request(LIST_URL))).status).toBe(401);
    expect((await upload(json('PUT', {}))).status).toBe(401);
    expect((await view(new Request('http://localhost'), ctx(X1))).status).toBe(401);
    expect((await review(json('PATCH', { status: 'rejected' }), ctx(X1))).status).toBe(401);
    expect((await exportExam(exportUrl('json'), ctx(X1))).status).toBe(401);
    expect((await certificates()).status).toBe(401);
  });

  it('lists the exams of a format, and refuses a missing or unknown format', async () => {
    const listed = await rows();
    // Every bundled telc-b1 exam is listed, x1 first; the test does not pin how many are bundled.
    expect(listed[0]).toEqual(expect.objectContaining({ id: X1, kind: 'reserved', reviewStatus: 'approved', sittings: 0 }));
    expect(listed.every((e) => e.kind === 'reserved' && e.source === 'bundled' && /^telc-b1__x\d+$/.test(e.id))).toBe(true);
    expect((await list(new Request('http://localhost/api/admin/exams'))).status).toBe(400);
    expect((await list(new Request('http://localhost/api/admin/exams?formatId=../../x'))).status).toBe(404);
  });

  it('shows an exam with every part, and 404s an unknown one', async () => {
    const file = (await (await view(new Request('http://localhost'), ctx(X1))).json()) as ExamFile;
    expect(file.examId).toBe(X1);
    expect(Object.keys(file.parts)).toHaveLength(12);
    expect((await view(new Request('http://localhost'), ctx('telc-b1__x9'))).status).toBe(404);
  });

  it('rejects and approves an exam', async () => {
    const res = await review(json('PATCH', { status: 'rejected' }), ctx(X1));
    expect(res.status).toBe(200);
    expect((await rows())[0].reviewStatus).toBe('rejected');
    await review(json('PATCH', { status: 'approved' }), ctx(X1));
    expect((await rows())[0].reviewStatus).toBe('approved');
    expect((await review(json('PATCH', { status: 'reserved' }), ctx(X1))).status).toBe(400);
    expect((await review(json('PATCH', { status: 'approved' }), ctx('telc-b1__x9'))).status).toBe(404);
  });

  it('exports JSON and YAML as attachments', async () => {
    const asJson = await exportExam(exportUrl('json'), ctx(X1));
    expect(asJson.headers.get('Content-Type')).toBe('application/json');
    expect(asJson.headers.get('Content-Disposition')).toBe(`attachment; filename="${X1}.json"`);
    const file = JSON.parse(await asJson.text()) as ExamFile;
    expect(file.examId).toBe(X1);
    const asYaml = await exportExam(exportUrl('yaml'), ctx(X1));
    expect(asYaml.headers.get('Content-Type')).toBe('application/yaml');
    expect(asYaml.headers.get('Content-Disposition')).toBe(`attachment; filename="${X1}.yaml"`);
    expect(parseYaml(await asYaml.text())).toEqual(file);
    expect((await exportExam(exportUrl('xml'), ctx(X1))).status).toBe(400);
    expect((await exportExam(exportUrl('json'), ctx('telc-b1__x9'))).status).toBe(404);
  });

  it('rejects an upload with a missing part, naming it, and changes nothing', async () => {
    const file = (await (await view(new Request('http://localhost'), ctx(X1))).json()) as ExamFile;
    delete file.parts['hoeren-3'];
    const res = await upload(json('PUT', { format: 'json', text: JSON.stringify(file) }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/missing part hoeren-3/);
    expect((await rows())[0].source).toBe('bundled');
  });

  it('replaces an exam from YAML, reporting its sittings, and refuses a new reserved exam', async () => {
    testUser(getDb());
    getDb()
      .prepare("INSERT INTO exam_sittings (user_id, exam_id, format_id, block, status, started_at) VALUES ('test-user', ?, 'telc-b1', 'written', 'failed', '2026-12-01T10:00:00.000Z')")
      .run(X1);
    const file = (await (await view(new Request('http://localhost'), ctx(X1))).json()) as ExamFile;
    const res = await upload(json('PUT', { format: 'yaml', text: stringifyYaml(file) }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ examId: X1, created: false, sittings: 1 });
    expect((await rows())[0].source).toBe('uploaded');

    const added = await upload(json('PUT', { format: 'json', text: JSON.stringify({ ...file, examId: 'telc-b1__x9' }) }));
    expect(added.status).toBe(400);
    expect((await added.json()).error).toMatch(/can only replace an existing reserved exam/);
  });

  it('refuses a malformed upload request', async () => {
    expect((await upload(json('PUT', { format: 'json' }))).status).toBe(400);
    expect((await upload(json('PUT', { format: 'xml', text: '{}' }))).status).toBe(400);
    const bad = await upload(json('PUT', { format: 'json', text: '{nope' }));
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toMatch(/not valid JSON/);
  });

  it('lists the certificates with their links, never the signed credential', async () => {
    testUser(getDb(), { id: 'anna' });
    getDb()
      .prepare("INSERT INTO certificates (user_id, id, level, holder_name, issued_at, written_percent, oral_percent, credential_jwt) VALUES ('anna', 'c-1', 'B1', 'Anna', '2026-12-01T10:00:00.000Z', 81, 74, 'jwt')")
      .run();
    const body = await (await certificates()).json();
    expect(body).toEqual([
      {
        id: 'c-1',
        level: 'B1',
        holderName: 'Anna',
        email: 'anna@example.com',
        issuedAt: '2026-12-01T10:00:00.000Z',
        writtenPercent: 81,
        oralPercent: 74,
        pdfUrl: '/api/admin/exams/certificates/c-1/pdf',
        verifyUrl: 'http://localhost:3000/badges/verify/c-1',
      },
    ]);
  });
});
