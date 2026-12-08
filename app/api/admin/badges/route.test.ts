// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { getDb, closeDb } from '@/lib/db/client';
import { getIssuerKeys } from '@/lib/badges/keys';
import { getSetting } from '@/lib/services/appSettings';

vi.mock('@/lib/auth/adminSession', () => ({ isAdminSessionValid: vi.fn() }));
import { isAdminSessionValid } from '@/lib/auth/adminSession';
import { GET, PUT, POST } from './route';

const json = (method: string, body: unknown) => new Request('http://localhost/api/admin/badges', { method, body: JSON.stringify(body) });
const settings = async () => (await GET()).json();

describe('/api/admin/badges', () => {
  let prev: string | undefined;
  beforeEach(() => {
    prev = process.env.GAIT_DATA_DIR;
    process.env.GAIT_DATA_DIR = mkdtempSync(join(tmpdir(), 'gait-admin-badges-'));
    vi.mocked(isAdminSessionValid).mockResolvedValue(true);
  });

  afterEach(() => {
    closeDb();
    if (prev === undefined) delete process.env.GAIT_DATA_DIR;
    else process.env.GAIT_DATA_DIR = prev;
  });

  it('returns 401 without an admin session', async () => {
    vi.mocked(isAdminSessionValid).mockResolvedValue(false);
    expect((await GET()).status).toBe(401);
    expect((await PUT(json('PUT', { publicBaseUrl: 'https://a.example' }))).status).toBe(401);
    expect((await POST(json('POST', { rotate: true }))).status).toBe(401);
  });

  it('reports no URL and no key before the first certificate, without creating a key', async () => {
    expect(await settings()).toEqual({ publicBaseUrl: null, effectiveBaseUrl: 'http://localhost:3000', key: null, previousKeys: 0 });
    expect(getSetting(getDb(), 'badge_keys')).toBeNull();
  });

  it('saves the public base URL without a trailing slash, refuses a bad one, and clears an empty one', async () => {
    const res = await PUT(json('PUT', { publicBaseUrl: ' https://nadoch.tail1234.ts.net/ ' }));
    expect(res.status).toBe(200);
    expect(await settings()).toMatchObject({ publicBaseUrl: 'https://nadoch.tail1234.ts.net', effectiveBaseUrl: 'https://nadoch.tail1234.ts.net' });
    for (const bad of ['nadoch.ts.net', 'ftp://x.example', 'https://x.example/?q=1', 'https://x.example/#a', 42]) {
      const refused = await PUT(json('PUT', { publicBaseUrl: bad }));
      expect(refused.status).toBe(400);
      expect((await refused.json()).error).toMatch(/http/);
    }
    expect((await settings()).publicBaseUrl).toBe('https://nadoch.tail1234.ts.net');
    await PUT(json('PUT', { publicBaseUrl: '' }));
    expect((await settings()).publicBaseUrl).toBeNull();
  });

  it('shows the key fingerprint, never private material, and rotates only when confirmed', async () => {
    await getIssuerKeys(getDb());
    const before = await settings();
    expect(before.key).toEqual({ kid: 'key-1', fingerprint: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/) });
    expect(JSON.stringify(before)).not.toMatch(/privateEnc|"d"/);

    expect((await POST(json('POST', {}))).status).toBe(400);
    expect((await settings()).key).toEqual(before.key);

    const rotated = await POST(json('POST', { rotate: true }));
    expect(rotated.status).toBe(200);
    const after = await rotated.json();
    expect(after.key.kid).toBe('key-2');
    expect(after.key.fingerprint).not.toBe(before.key.fingerprint);
    expect(after.previousKeys).toBe(1);
    expect(JSON.stringify(after)).not.toMatch(/privateEnc|"d"/);
  });
});
