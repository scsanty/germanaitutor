// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { closeDb, getDb } from '@/lib/db/client';
import { ensureSetupCode, resetSetupCodeLimits } from '@/lib/auth/setupCode';
import { POST } from './route';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gait-setup-'));
  process.env.GAIT_DATA_DIR = dir;
  resetSetupCodeLimits();
});
afterEach(() => {
  closeDb();
  rmSync(dir, { recursive: true, force: true });
});

const post = (body: Record<string, unknown>) =>
  POST(new Request('http://localhost:3000/api/setup', { method: 'POST', headers: { 'Content-Type': 'application/json', origin: 'http://localhost:3000' }, body: JSON.stringify({ setupCode: ensureSetupCode(), ...body }) }));

describe('POST /api/setup', () => {
  it('creates the Owner, signs them in, then refuses any further setup', async () => {
    const res = await post({ name: 'Olga', email: 'olga@example.com', password: 'a long password' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, signedIn: true });
    expect(res.headers.getSetCookie().some((c) => c.startsWith('better-auth.session_token='))).toBe(true);
    const again = await post({ name: 'Eve', email: 'eve@example.com', password: 'another password' });
    expect(again.status).toBe(409);
    expect(await again.json()).toEqual({ error: 'setup_done' });
    expect(getDb().prepare('SELECT COUNT(*) AS n FROM "user"').get()).toEqual({ n: 1 });
  });

  it('refuses a non-JSON body (a cross-site simple POST) and creates nothing', async () => {
    const res = await POST(
      new Request('http://localhost:3000/api/setup', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ name: 'Eve', email: 'eve@example.com', password: 'a long password' }) }),
    );
    expect(res.status).toBe(415);
    expect(getDb().prepare('SELECT COUNT(*) AS n FROM "user"').get()).toEqual({ n: 0 });
  });

  it('answers 400 for bad input', async () => {
    const res = await post({ name: 'Olga', email: 'olga@example.com', password: 'short' });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid_input', field: 'password' });
  });
});
