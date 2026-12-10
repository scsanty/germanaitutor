// @vitest-environment node
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
vi.mock('@/lib/auth/session', async () => (await import('@/test/session')).sessionModuleMock());
import { signInAs } from '@/test/session';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { PDFDocument } from 'pdf-lib';
import { getDb, closeDb } from '@/lib/db/client';
import { passLevelExam } from '@/test/tutoringFixtures';
import { POST as issue } from './route';
import { GET as pdf } from './[id]/pdf/route';
import { POST as regenerate } from './[id]/regenerate/route';

let prev: string | undefined;
beforeEach(() => {
  prev = process.env.GAIT_DATA_DIR;
  process.env.GAIT_DATA_DIR = mkdtempSync(join(tmpdir(), 'certificates-'));
  signInAs(getDb());
});
afterEach(() => {
  closeDb();
  if (prev === undefined) delete process.env.GAIT_DATA_DIR;
  else process.env.GAIT_DATA_DIR = prev;
});

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const post = (body: unknown) => new Request('http://localhost/api/certificates', { method: 'POST', body: JSON.stringify(body) });

// A corrupt badge key store makes signing fail (it is never silently replaced).
const breakKeyStore = () => getDb().prepare("INSERT INTO app_settings (key, value) VALUES ('badge_keys', 'corrupt')").run();

function storeCertificate() {
  getDb()
    .prepare(
      "INSERT INTO certificates (user_id, id, level, holder_name, issued_at, written_percent, oral_percent, credential_jwt) VALUES ('test-user', 'c-1', 'B1', 'Анна', '2026-12-02T09:00:00.000Z', 72, 80, 'jwt')"
    )
    .run();
}

describe('GET /api/certificates/[id]/pdf', () => {
  it('renders the stored certificate as a one-page PDF download', async () => {
    storeCertificate();
    const res = await pdf(new Request('http://localhost/api/certificates/c-1/pdf'), ctx('c-1'));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/pdf');
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="nadoch-sprachnachweis-b1.pdf"');
    const bytes = Buffer.from(await res.arrayBuffer());
    expect(bytes.subarray(0, 4).toString('latin1')).toBe('%PDF');
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getSubject()).toContain('c-1');
  });

  it('is 404 for an unknown certificate', async () => {
    const res = await pdf(new Request('http://localhost/api/certificates/x/pdf'), ctx('x'));
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ code: 'not_found' });
  });
});

describe("another user's certificate (plan-7 carry, B3)", () => {
  it('answers 404 to the PDF and to regenerate, never 403, and leaves it unchanged', async () => {
    storeCertificate();
    signInAs(getDb(), { id: 'ben' });
    expect((await pdf(new Request('http://localhost/api/certificates/c-1/pdf'), ctx('c-1'))).status).toBe(404);
    expect((await regenerate(new Request('http://localhost', { method: 'POST' }), ctx('c-1'))).status).toBe(404);
    expect(getDb().prepare("SELECT holder_name, credential_jwt FROM certificates WHERE id = 'c-1'").get()).toEqual({ holder_name: 'Анна', credential_jwt: 'jwt' });
  });

  it("issues nothing to a user from another user's passed exam", async () => {
    passLevelExam(getDb(), 'generic', 'B1', undefined, undefined, 'test-user');
    signInAs(getDb(), { id: 'ben' });
    const res = await issue(post({ level: 'B1' }));
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(getDb().prepare('SELECT COUNT(*) AS n FROM certificates').get()).toEqual({ n: 0 });
  });
});

describe('POST /api/certificates/[id]/regenerate', () => {
  it('is 404 for an unknown certificate', async () => {
    const res = await regenerate(new Request('http://localhost', { method: 'POST' }), ctx('x'));
    expect(res.status).toBe(404);
  });

  it('re-signs the stored certificate with the current name', async () => {
    storeCertificate();
    const res = await regenerate(new Request('http://localhost', { method: 'POST' }), ctx('c-1'));
    expect(res.status).toBe(200);
    const row = getDb().prepare("SELECT holder_name, credential_jwt FROM certificates WHERE id = 'c-1'").get() as { holder_name: string; credential_jwt: string };
    expect(row.holder_name).toBe('Test User'); // S12: the profile name starts from the account name
    expect(row.credential_jwt.split('.')).toHaveLength(3);
  });

  it('reports a signing failure (an unreadable key store) and keeps the stored certificate', async () => {
    storeCertificate();
    breakKeyStore();
    const res = await regenerate(new Request('http://localhost', { method: 'POST' }), ctx('c-1'));
    expect(res.status).toBe(502);
    expect(await res.json()).toMatchObject({ code: 'certificate_failed' });
    expect(getDb().prepare("SELECT holder_name FROM certificates WHERE id = 'c-1'").get()).toEqual({ holder_name: 'Анна' });
  });
});

describe('POST /api/certificates', () => {
  it('refuses a bad level, and a level without both NaDoch blocks passed', async () => {
    expect((await issue(post({ level: 'Z9' }))).status).toBe(400);
    passLevelExam(getDb(), 'generic', 'B1', ['written'], undefined, 'test-user');
    const res = await issue(post({ level: 'B1' }));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: 'bad_request' });
  });

  it('issues and stores a signed certificate for an eligible level', async () => {
    passLevelExam(getDb(), 'generic', 'B1', undefined, undefined, 'test-user');
    const res = await issue(post({ level: 'B1' }));
    expect(res.status).toBeLessThan(300);
    expect(getDb().prepare("SELECT level FROM certificates").all()).toEqual([{ level: 'B1' }]);
  });

  it('reports a signing failure for an eligible level, storing nothing', async () => {
    passLevelExam(getDb(), 'generic', 'B1', undefined, undefined, 'test-user');
    breakKeyStore();
    const res = await issue(post({ level: 'B1' }));
    expect(res.status).toBe(502);
    expect(getDb().prepare('SELECT COUNT(*) AS n FROM certificates').get()).toEqual({ n: 0 });
  });
});
