// @vitest-environment node
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
vi.mock('@/lib/auth/session', async () => (await import('@/test/session')).sessionModuleMock());
import { signInAs } from '@/test/session';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { getDb, closeDb } from '@/lib/db/client';
import { passLevelExam } from '@/test/tutoringFixtures';
import { GET } from './route';

let prev: string | undefined;
beforeEach(() => {
  prev = process.env.GAIT_DATA_DIR;
  process.env.GAIT_DATA_DIR = mkdtempSync(join(tmpdir(), 'exam-history-'));
  signInAs(getDb());
});
afterEach(() => {
  closeDb();
  if (prev === undefined) delete process.env.GAIT_DATA_DIR;
  else process.env.GAIT_DATA_DIR = prev;
});

describe('GET /api/level-exam/history', () => {
  it('lists sittings newest first, with track and level, and the certificates', async () => {
    const db = getDb();
    db.exec(`
      INSERT INTO exams (id, format_id, kind, review_status, created_at) VALUES ('generic-a2__x1', 'generic-a2', 'reserved', 'approved', 'x'), ('telc-b1__x1', 'telc-b1', 'reserved', 'approved', 'x');
      INSERT INTO exam_sittings (user_id, exam_id, format_id, block, status, started_at, finished_at, score, max_score)
        VALUES ('test-user', 'telc-b1__x1', 'telc-b1', 'written', 'failed', '2026-10-01T09:00:00.000Z', '2026-10-01T10:30:00.000Z', 40, 100),
               ('test-user', 'generic-a2__x1', 'generic-a2', 'oral', 'passed', '2026-10-05T09:00:00.000Z', '2026-10-05T09:30:00.000Z', 18, 24),
               ('test-user', 'generic-a2__x1', 'generic-a2', 'written', 'in_progress', '2026-10-06T09:00:00.000Z', NULL, NULL, NULL);
      INSERT INTO certificates (user_id, id, level, holder_name, issued_at, written_percent, oral_percent, credential_jwt)
        VALUES ('test-user', 'c-1', 'A2', 'Ana', '2026-10-05T10:00:00.000Z', 80, 75, 'jwt');
    `);
    const body = await (await GET()).json();
    expect(body.sittings.map((s: any) => [s.track, s.level, s.block, s.status])).toEqual([
      ['generic', 'A2', 'written', 'in_progress'],
      ['generic', 'A2', 'oral', 'passed'],
      ['telc', 'B1', 'written', 'failed'],
    ]);
    expect(body.sittings[1]).toMatchObject({ score: 18, maxScore: 24, date: '2026-10-05' });
    expect(body.certificates).toEqual([{ id: 'c-1', level: 'A2', holderName: 'Ana', issuedAt: '2026-10-05T10:00:00.000Z', writtenPercent: 80, oralPercent: 75 }]);
    expect(body.issuable).toEqual([]);
  });

  it('lists the NaDoch levels passed in both blocks that have no certificate (S14)', async () => {
    const db = getDb();
    passLevelExam(db, 'generic', 'B1', undefined, undefined, 'test-user');
    passLevelExam(db, 'generic', 'A1', ['written'], undefined, 'test-user');
    passLevelExam(db, 'telc', 'B2', undefined, undefined, 'test-user');
    expect((await (await GET()).json()).issuable).toEqual(['B1']);
  });

  it("shows nothing of another user's sittings or certificates (plan-7 carry)", async () => {
    const db = getDb();
    passLevelExam(db, 'generic', 'B1', undefined, undefined, 'test-user');
    db.prepare("INSERT INTO certificates (user_id, id, level, holder_name, issued_at, written_percent, oral_percent, credential_jwt) VALUES ('test-user', 'c-9', 'A2', 'Ana', 'x', 1, 1, 'jwt')").run();
    signInAs(db, { id: 'ben' });
    expect(await (await GET()).json()).toEqual({ sittings: [], certificates: [], issuable: [] });
  });
});
