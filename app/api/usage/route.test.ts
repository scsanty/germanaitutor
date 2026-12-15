// app/api/usage/route.test.ts
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
vi.mock('@/lib/auth/session', async () => (await import('@/test/session')).sessionModuleMock());
import { signInAs } from '@/test/session';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { getDb, closeDb } from '@/lib/db/client';
import { GET } from './route';

describe('/api/usage', () => {
  beforeEach(() => {
    process.env.GAIT_DATA_DIR = mkdtempSync(join(tmpdir(), 'gait-api-'));
    signInAs(getDb());
    getDb().exec(`INSERT INTO provider_connections (id, provider_type, user_id) VALUES (1, 'anthropic', 'test-user')`);
    getDb().exec(
      `INSERT INTO provider_usage (connection_id, date, request_count, token_count, user_id) VALUES (1, '2026-09-20', 3, 500, 'test-user')`
    );
  });

  afterEach(() => {
    closeDb();
    delete process.env.GAIT_DATA_DIR;
  });

  it('returns usage history for a connection', async () => {
    const res = await GET(new Request('http://localhost/api/usage?connectionId=1&days=30'));
    const body = await res.json();
    expect(body).toEqual([{ date: '2026-09-20', requestCount: 3, tokenCount: 500 }]);
  });

  it("never shows another user's usage (BYOK)", async () => {
    signInAs(getDb(), { id: 'ben' });
    const res = await GET(new Request('http://localhost/api/usage?connectionId=1&days=30'));
    expect(await res.json()).toEqual([]);
  });
});
