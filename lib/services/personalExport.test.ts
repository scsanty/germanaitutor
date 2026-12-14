// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { strFromU8, unzipSync } from 'fflate';
import { closeDb, getDb } from '@/lib/db/client';
import { PER_USER_TABLES } from '@/lib/db/userScope';
import { createTestUser } from '@/test/users';
import { seedEveryPerUserTable } from '@/test/seedEveryPerUserTable';
import { exportUserData } from './personalExport';

// Task 9 (preflight S15, §5 T9): the personal export is one JSON file per per-user table with the caller's rows only,
// with a row count equal to the database's, and none of anyone's secrets.
let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gait-export-'));
  process.env.GAIT_DATA_DIR = dir;
});
afterEach(() => {
  closeDb();
  rmSync(dir, { recursive: true, force: true });
  delete process.env.GAIT_DATA_DIR;
});

const db = () => getDb();

async function exported() {
  const anna = await createTestUser(db(), { email: 'anna@example.com', name: 'Anna', password: 'anna-password-secret' });
  const ben = await createTestUser(db(), { email: 'ben@example.com', name: 'Ben' });
  const a = seedEveryPerUserTable(db(), anna.id, 'A');
  const b = seedEveryPerUserTable(db(), ben.id, 'B');
  const files = unzipSync(exportUserData(db(), anna.id));
  const text = Object.fromEntries(Object.entries(files).map(([name, bytes]) => [name, strFromU8(bytes)]));
  return { anna, ben, a, b, text };
}

describe('exportUserData', () => {
  it("holds one JSON file per per-user table with exactly the user's rows, plus their messages, account and roles", async () => {
    const { anna, a, text } = await exported();
    const tables = [...PER_USER_TABLES, 'freestyle_messages', 'user', 'user_roles'];
    expect(Object.keys(text).sort()).toEqual([...tables.map((t) => `${t}.json`), 'README.txt'].sort());
    for (const table of PER_USER_TABLES) {
      const rows = JSON.parse(text[`${table}.json`]) as { user_id: string }[];
      const count = (db().prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id = ?`).get(anna.id) as { n: number }).n;
      expect(count, table).toBeGreaterThan(0);
      expect(rows.length, table).toBe(count);
      expect(rows.every((r) => r.user_id === anna.id), table).toBe(true);
    }
    expect(JSON.parse(text['freestyle_messages.json'])).toEqual([expect.objectContaining({ session_id: a.freestyleSessionIds[0], content: 'A-freestyle-message' })]);
    expect(JSON.parse(text['user.json'])).toEqual({ id: anna.id, email: 'anna@example.com', name: 'Anna', createdAt: expect.any(String) });
    expect(JSON.parse(text['user_roles.json'])).toEqual([{ user_id: anna.id, role: 'student' }]);
  });

  it("contains nothing of the other user's, and no key, password hash, session token or other secret", async () => {
    const { anna, ben, a, b, text } = await exported();
    const all = Object.values(text).join('\n');
    expect(all).not.toContain(ben.id);
    expect(all).not.toContain('ben@example.com');
    expect(all).not.toMatch(/B-[a-z_]+-/);
    expect(all).not.toContain('encrypted_api_key');
    for (const secret of [...a.secrets, ...b.secrets]) expect(all).not.toContain(secret);
    const hash = (db().prepare('SELECT password FROM account WHERE userId = ?').get(anna.id) as { password: string }).password;
    expect(all).not.toContain(hash);
    // The provider connection is there, without its key.
    expect(JSON.parse(text['provider_connections.json'])).toEqual([expect.objectContaining({ label: 'A-provider_connections-label' })]);
  });

  it('explains the files in English and German, and the user with no rows gets empty lists', async () => {
    const carl = await createTestUser(db(), { email: 'carl@example.com' });
    const text = Object.fromEntries(Object.entries(unzipSync(exportUserData(db(), carl.id))).map(([n, b]) => [n, strFromU8(b)]));
    expect(text['README.txt']).toContain('provider_connections.json');
    expect(text['README.txt']).toMatch(/Your data/);
    expect(text['README.txt']).toMatch(/Deine Daten/);
    expect(JSON.parse(text['lesson_attempts.json'])).toEqual([]);
  });
});
