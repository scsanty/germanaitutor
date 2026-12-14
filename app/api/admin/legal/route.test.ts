import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { closeDb } from '@/lib/db/client';

vi.mock('@/lib/auth/session', async () => (await import('@/test/session')).sessionModuleMock());
import { mockSignedIn, mockSignedOut, TEST_ADMIN } from '@/test/session';
import { GET, PUT } from './route';

const put = (body: unknown) => PUT(new Request('http://localhost', { method: 'PUT', body: JSON.stringify(body) }));

describe('/api/admin/legal', () => {
  beforeEach(() => {
    process.env.GAIT_DATA_DIR = mkdtempSync(join(tmpdir(), 'gait-legal-route-'));
    mockSignedIn(TEST_ADMIN);
  });
  afterEach(() => {
    closeDb();
    delete process.env.GAIT_DATA_DIR;
  });

  it('401 signed out, 403 for a student or a content admin', async () => {
    mockSignedOut();
    expect((await GET()).status).toBe(401);
    for (const roles of [['student'], ['content_admin', 'student']] as const) {
      mockSignedIn({ id: 'u', roles: [...roles] });
      expect((await GET()).status).toBe(403);
      expect((await put({ kind: 'impressum', locale: 'en', markdown: 'x' })).status).toBe(403);
    }
  });

  it('the Owner saves and reads back; a bad page is 400', async () => {
    expect((await put({ kind: 'impressum', locale: 'de', markdown: '# Mein Impressum' })).status).toBe(200);
    const { texts } = await (await GET()).json();
    expect(texts.impressum.de).toEqual({ markdown: '# Mein Impressum', custom: true });
    expect(texts.impressum.en.custom).toBe(false);
    expect((await put({ kind: 'terms', locale: 'de', markdown: 'x' })).status).toBe(400);
  });
});
