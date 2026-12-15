// @vitest-environment node
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
vi.mock('@/lib/auth/session', async () => (await import('@/test/session')).sessionModuleMock());
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { mockSignedIn } from '@/test/session';
import { openSingleUserDb } from '@/test/singleUserDb';
import { closeDb, getDb } from '@/lib/db/client';
import { loadOrCreateMasterKey } from '@/lib/crypto/keyfile';
import { ensureSetupCode, resetSetupCodeLimits, setupCodePath, WRONG_PER_IP } from '@/lib/auth/setupCode';
import { POST as setupRoute } from './route';
import { POST as resetRoute } from '../reset/route';
import { POST as importRoute } from '../backup/import/route';

// Final review I1: while no user exists, /api/setup needs the one-time setup code from the server log or
// <data dir>/setup-code. A reset or a zero-user import makes a new one; the old one never works again.
let dir: string;
let log: { mock: { calls: unknown[][] }; mockRestore: () => void };
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gait-setup-code-'));
  process.env.GAIT_DATA_DIR = dir;
  resetSetupCodeLimits();
  log = vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
  log.mockRestore();
  closeDb();
  rmSync(dir, { recursive: true, force: true });
  delete process.env.GAIT_DATA_DIR;
});

const OWNER = { name: 'Olga', email: 'olga@example.com', password: 'a long password' };
const setup = (body: Record<string, unknown>, ip = '100.64.0.9') =>
  setupRoute(
    new Request('http://localhost:3000/api/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', origin: 'http://localhost:3000', 'x-forwarded-for': ip },
      body: JSON.stringify(body),
    }),
  );
const users = () => (getDb().prepare('SELECT COUNT(*) AS n FROM "user"').get() as { n: number }).n;
const fileCode = () => readFileSync(setupCodePath(), 'utf8').trim();
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
function zeroUserArchive(): Buffer {
  const legacy = openSingleUserDb();
  const db = legacy.serialize();
  legacy.close();
  const keyBuf = Buffer.from(loadOrCreateMasterKey().toString('hex'));
  const envelope = { version: 2, exportedAt: 'then', db: db.toString('base64'), dbHash: sha(db), key: keyBuf.toString('base64'), keyHash: sha(keyBuf), audio: {} };
  return gzipSync(Buffer.from(JSON.stringify(envelope)));
}
const importArchive = (archive: Buffer) => importRoute(new Request('http://localhost/api/backup/import', { method: 'POST', body: new Uint8Array(archive) }));

describe('the setup code (final review I1)', () => {
  it('is written to <data dir>/setup-code with mode 0600 and printed to the log once', () => {
    const code = ensureSetupCode()!;
    expect(code).toMatch(/^[A-Z2-9]{16}$/);
    expect(statSync(setupCodePath()).mode & 0o777).toBe(0o600);
    expect(fileCode().replace(/-/g, '')).toBe(code);
    expect(ensureSetupCode()).toBe(code);
    expect(log.mock.calls.filter((args: unknown[]) => String(args[0]).includes('Setup code')).length).toBe(1);
  });

  it('refuses setup without a code or with a wrong one, and creates no user', async () => {
    ensureSetupCode();
    for (const setupCode of [undefined, '', 'AAAA-AAAA-AAAA-AAAA', 42]) {
      const res = await setup({ ...OWNER, setupCode });
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: 'setup_code' });
    }
    expect(users()).toBe(0);
  });

  it('accepts the right code (any case, with or without hyphens) and consumes it', async () => {
    ensureSetupCode();
    const res = await setup({ ...OWNER, setupCode: fileCode().toLowerCase() });
    expect(res.status).toBe(200);
    expect(users()).toBe(1);
    expect(existsSync(setupCodePath())).toBe(false);
    expect(ensureSetupCode()).toBeNull();
  });

  it('rate-limits wrong codes: after the limit even the right code is refused', async () => {
    const right = ensureSetupCode()!;
    for (let i = 0; i < WRONG_PER_IP; i++) expect((await setup({ ...OWNER, setupCode: 'WRONG' })).status).toBe(403);
    const limited = await setup({ ...OWNER, setupCode: right });
    expect(limited.status).toBe(429);
    expect(await limited.json()).toEqual({ error: 'too_many_attempts' });
    expect(users()).toBe(0);
    expect((await setup({ ...OWNER, setupCode: right }, '100.64.0.10')).status).toBe(200);
  });

  it('after a reset a new code is needed, and the old one no longer works', async () => {
    expect((await setup({ ...OWNER, setupCode: ensureSetupCode() })).status).toBe(200);
    expect(ensureSetupCode()).toBeNull(); // consumed by the setup
    mockSignedIn({ id: 'owner', roles: ['owner', 'content_admin', 'student'] });
    expect((await resetRoute()).status).toBe(200);
    const first = fileCode();
    expect((await resetRoute()).status).toBe(200);
    const second = fileCode();
    expect(second).not.toBe(first);
    expect((await setup({ ...OWNER, setupCode: first })).status).toBe(403);
    expect((await setup({ ...OWNER, setupCode: second })).status).toBe(200);
    expect(users()).toBe(1);
  });

  it('a zero-user import needs a new code too, and the code from before the import no longer works', async () => {
    const before = ensureSetupCode()!;
    mockSignedIn({ id: 'owner', roles: ['owner', 'content_admin', 'student'] });
    expect(await (await importArchive(zeroUserArchive())).json()).toEqual({ ok: true, signedOut: true });
    expect(users()).toBe(0);
    const after = fileCode();
    expect(after.replace(/-/g, '')).not.toBe(before);
    expect((await setup({ ...OWNER, setupCode: before })).status).toBe(403);
    expect((await setup({ ...OWNER, setupCode: after })).status).toBe(200);
    expect(users()).toBe(1);
  });

  it('an import that brings users leaves no setup code behind', async () => {
    ensureSetupCode();
    mockSignedIn({ id: 'owner', roles: ['owner', 'content_admin', 'student'] });
    expect((await setup({ ...OWNER, setupCode: fileCode() })).status).toBe(200);
    const res = await importRoute(new Request('http://localhost/api/backup/import', { method: 'POST', body: new Uint8Array(await exportArchive()) }));
    expect(res.status).toBe(200);
    expect(users()).toBe(1);
    expect(existsSync(setupCodePath())).toBe(false);
  });
});

async function exportArchive(): Promise<Buffer> {
  const { GET } = await import('../backup/export/route');
  return Buffer.from(await (await GET()).arrayBuffer());
}
