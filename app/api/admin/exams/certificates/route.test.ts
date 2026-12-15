// @vitest-environment node
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
vi.mock('@/lib/auth/session', async () => (await import('@/test/session')).sessionModuleMock());
import { signInAs, TEST_ADMIN } from '@/test/session';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { getDb, closeDb } from '@/lib/db/client';
import { GET as list } from './route';
import { GET as adminPdf } from './[id]/pdf/route';
import { GET as userPdf } from '@/app/api/certificates/[id]/pdf/route';

// Task 7: the Owner's certificate list spans every user (listAll); the user PDF route stays the holder's own.
let prev: string | undefined;
beforeEach(() => {
  prev = process.env.GAIT_DATA_DIR;
  process.env.GAIT_DATA_DIR = mkdtempSync(join(tmpdir(), 'admin-certificates-'));
  const db = getDb();
  signInAs(db, { id: 'anna' });
  signInAs(db, { id: 'ben' });
  const insert = db.prepare(
    "INSERT INTO certificates (user_id, id, level, holder_name, issued_at, written_percent, oral_percent, credential_jwt) VALUES (?, ?, 'B1', ?, ?, 72, 80, 'jwt')"
  );
  insert.run('anna', 'c-anna', 'Anna', '2026-12-01T09:00:00.000Z');
  insert.run('ben', 'c-ben', 'Ben', '2026-12-02T09:00:00.000Z');
});
afterEach(() => {
  closeDb();
  if (prev === undefined) delete process.env.GAIT_DATA_DIR;
  else process.env.GAIT_DATA_DIR = prev;
});

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

describe('GET /api/admin/exams/certificates', () => {
  it("lists every user's certificate for the Owner, newest first, with the holder's email and the admin PDF link", async () => {
    signInAs(getDb(), TEST_ADMIN);
    const res = await list();
    expect(res.status).toBe(200);
    const rows = await res.json();
    expect(rows.map((r: { id: string; email: string }) => [r.id, r.email])).toEqual([
      ['c-ben', 'ben@example.com'],
      ['c-anna', 'anna@example.com'],
    ]);
    expect(rows[0].pdfUrl).toBe('/api/admin/exams/certificates/c-ben/pdf');
    expect(JSON.stringify(rows)).not.toContain('jwt');
  });

  it('refuses a student and a content admin', async () => {
    signInAs(getDb(), { id: 'anna' });
    expect((await list()).status).toBe(403);
    signInAs(getDb(), { id: 'editor', roles: ['content_admin'] });
    expect((await list()).status).toBe(403);
  });
});

describe('GET /api/admin/exams/certificates/[id]/pdf', () => {
  it("renders any user's certificate for the Owner, while the user PDF route stays the holder's own", async () => {
    signInAs(getDb(), TEST_ADMIN);
    const res = await adminPdf(new Request('http://localhost'), ctx('c-ben'));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/pdf');
    expect((await userPdf(new Request('http://localhost'), ctx('c-ben'))).status).toBe(404);
    expect((await adminPdf(new Request('http://localhost'), ctx('nope'))).status).toBe(404);
  });

  it('refuses a student, even for their own certificate', async () => {
    signInAs(getDb(), { id: 'ben' });
    expect((await adminPdf(new Request('http://localhost'), ctx('c-ben'))).status).toBe(403);
    expect((await userPdf(new Request('http://localhost'), ctx('c-ben'))).status).toBe(200);
  });
});
