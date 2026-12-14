// @vitest-environment node
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
vi.mock('@/lib/auth/session', async () => (await import('@/test/session')).sessionModuleMock());
import Database from 'better-sqlite3';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { mockSignedIn, signInAs } from '@/test/session';
import { createTestUser } from '@/test/users';
import { openSingleUserDb } from '@/test/singleUserDb';
import { closeDb, getDb, getDbPath } from '@/lib/db/client';
import { defaultKeyFilePath, loadOrCreateMasterKey } from '@/lib/crypto/keyfile';
import { setupOwner } from '@/lib/auth/setup';
import { GET as exportRoute } from './export/route';
import { POST as importRoute } from './import/route';
import { POST as resetRoute } from '../reset/route';

// Task 9: the instance backup in a multi-user world (preflight B5, S14). Owner only; the archive carries the accounts
// but no sign-in session or verification token, and an import never brings old sessions back.
let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gait-backup-accounts-'));
  process.env.GAIT_DATA_DIR = dir;
  signInAs(getDb(), { roles: ['owner', 'content_admin', 'student'] });
});
afterEach(() => {
  closeDb();
  rmSync(dir, { recursive: true, force: true });
  delete process.env.GAIT_DATA_DIR;
});

const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const importRequest = (archive: Buffer) => new Request('http://localhost/api/backup/import', { method: 'POST', body: new Uint8Array(archive) });
const count = (db: Database.Database, table: string) => (db.prepare(`SELECT COUNT(*) AS n FROM "${table}"`).get() as { n: number }).n;
// An archive as an older build made it: the database file exactly as it is, sessions and all.
function rawArchive(dbBuf: Buffer, key = loadOrCreateMasterKey()): Buffer {
  const keyBuf = Buffer.from(key.toString('hex'));
  const envelope = { version: 2, exportedAt: 'then', db: dbBuf.toString('base64'), dbHash: sha(dbBuf), key: keyBuf.toString('base64'), keyHash: sha(keyBuf), audio: {} };
  return gzipSync(Buffer.from(JSON.stringify(envelope)));
}
function addSessionAndVerification(userId: string) {
  const now = new Date().toISOString();
  getDb().prepare("INSERT INTO session (id, expiresAt, token, createdAt, updatedAt, userId) VALUES ('s1', '2099-01-01', 'old-session-token', ?, ?, ?)").run(now, now, userId);
  getDb().prepare("INSERT INTO verification (id, identifier, value, expiresAt, createdAt, updatedAt) VALUES ('v1', 'magic-token', '{}', '2099-01-01', ?, ?)").run(now, now);
}

describe('the instance backup and reset are for the Owner only', () => {
  it('a student or a Content admin gets 403 on export, import and reset, and nothing changes', async () => {
    for (const roles of [['student'], ['content_admin', 'student']] as const) {
      mockSignedIn({ id: 'test-user', roles: [...roles] });
      expect((await exportRoute()).status).toBe(403);
      expect((await importRoute(importRequest(Buffer.from('x')))).status).toBe(403);
      expect((await resetRoute()).status).toBe(403);
      expect(count(getDb(), 'user')).toBe(1);
    }
  });
});

describe('what the backup carries (S14)', () => {
  it('keeps the accounts, but no session or verification row', async () => {
    const anna = await createTestUser(getDb(), { email: 'anna@example.com' });
    addSessionAndVerification(anna.id);
    const archive = Buffer.from(await (await exportRoute()).arrayBuffer());
    const envelope = JSON.parse(gunzipSync(archive).toString('utf8'));
    const file = join(dir, 'restored.db');
    writeFileSync(file, Buffer.from(envelope.db, 'base64'));
    const copy = new Database(file, { readonly: true });
    expect([count(copy, 'session'), count(copy, 'verification')]).toEqual([0, 0]);
    expect([count(copy, 'user'), count(copy, 'account')]).toEqual([2, 1]);
    copy.close();
    expect(readFileSync(file).includes('old-session-token')).toBe(false);
  });

  it('an import drops any session or verification row an older archive still holds, and signs everyone out', async () => {
    const anna = await createTestUser(getDb(), { email: 'anna@example.com' });
    addSessionAndVerification(anna.id);
    getDb().pragma('wal_checkpoint(TRUNCATE)');
    const archive = rawArchive(readFileSync(getDbPath()));
    const res = await importRoute(importRequest(archive));
    expect(await res.json()).toEqual({ ok: true, signedOut: true });
    expect([count(getDb(), 'session'), count(getDb(), 'verification')]).toEqual([0, 0]);
    expect(count(getDb(), 'user')).toBe(2);
  });

  it('exports on a fresh install that has no master key yet (it is created first)', async () => {
    rmSync(defaultKeyFilePath(), { force: true });
    expect(existsSync(defaultKeyFilePath())).toBe(false);
    const res = await exportRoute();
    expect(res.status).toBe(200);
    const envelope = JSON.parse(gunzipSync(Buffer.from(await res.arrayBuffer())).toString('utf8'));
    expect(Buffer.from(envelope.key, 'base64').equals(readFileSync(defaultKeyFilePath()))).toBe(true);
  });

  it('a pre-Accounts backup restores with no users, so setup comes next and gives its data to the new Owner (B7)', async () => {
    const legacy = openSingleUserDb();
    const archive = rawArchive(legacy.serialize());
    legacy.close();
    const res = await importRoute(importRequest(archive));
    expect(await res.json()).toEqual({ ok: true, signedOut: true });
    expect(count(getDb(), 'user')).toBe(0);
    const { userId } = await setupOwner({ email: 'owner@example.com', password: 'a long owner password', name: 'Olga' });
    expect(getDb().prepare('SELECT user_id, display_name FROM profile').all()).toEqual([{ user_id: userId, display_name: 'Anna' }]);
  });
});
