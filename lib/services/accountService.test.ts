// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { closeDb, getDb } from '@/lib/db/client';
import { PER_USER_TABLES } from '@/lib/db/userScope';
import { speechTmpDir } from '@/lib/speech/clips';
import { createTestUser } from '@/test/users';
import { rowsOfUser, seedEveryPerUserTable } from '@/test/seedEveryPerUserTable';
import { deleteUser } from './accountService';

// Task 9 (preflight S16, §5 T9): deleting an account removes every row and file that is the user's, and nothing of
// anyone else's. Both users have a row in every PER_USER_TABLES table, so neither side of the check is vacuous.
let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gait-account-'));
  process.env.GAIT_DATA_DIR = dir;
});
afterEach(() => {
  closeDb();
  rmSync(dir, { recursive: true, force: true });
  delete process.env.GAIT_DATA_DIR;
});

const db = () => getDb();
const SEEDED = [...PER_USER_TABLES, 'freestyle_messages', 'user', 'user_roles', 'session', 'account', 'passkey', 'pending_signups'];
const code = (fn: () => unknown) => {
  try {
    fn();
    return null;
  } catch (err) {
    return (err as { code?: string }).code;
  }
};

async function twoUsers() {
  const owner = await createTestUser(db(), { roles: ['owner', 'content_admin', 'student'], email: 'owner@example.com' });
  const anna = await createTestUser(db(), { email: 'anna@example.com' });
  const ben = await createTestUser(db(), { email: 'ben@example.com' });
  const a = seedEveryPerUserTable(db(), anna.id, 'A');
  const b = seedEveryPerUserTable(db(), ben.id, 'B');
  return { owner, anna, ben, a, b };
}

describe('deleteUser', () => {
  it("removes every row of the user in every table that names a user, and their speech files; the other user's rows and files stay", async () => {
    const { anna, ben, a, b } = await twoUsers();
    const notify = db().prepare("INSERT INTO admin_notifications (kind, problem_key, severity, title, body, created_at) VALUES ('provider_errors', ?, 'problem', 't', ?, 'now')");
    notify.run(`provider_errors:${anna.id}`, 'The active AI provider of anna@example.com failed');
    notify.run(`provider_errors:${ben.id}`, 'The active AI provider of ben@example.com failed');
    db().prepare("INSERT INTO invites (id, token_hash, email, roles, created_at, expires_at, used_at, used_by) VALUES ('i1', 'h1', 'anna@example.com', '[\"student\"]', 'now', 'later', 'now', ?)").run(anna.id);
    db().prepare("INSERT INTO invites (id, token_hash, email, roles, created_at, expires_at, used_at, used_by) VALUES ('i2', 'h2', 'ben@example.com', '[\"student\"]', 'now', 'later', 'now', ?)").run(ben.id);

    const annaBefore = rowsOfUser(db(), anna.id, a.freestyleSessionIds);
    const benBefore = rowsOfUser(db(), ben.id, b.freestyleSessionIds);
    for (const table of SEEDED) {
      expect(annaBefore[table], `Anna's ${table}`).toBeGreaterThan(0);
      expect(benBefore[table], `Ben's ${table}`).toBeGreaterThan(0);
    }

    deleteUser(db(), anna.id);

    const annaAfter = rowsOfUser(db(), anna.id, a.freestyleSessionIds);
    expect(Object.entries(annaAfter).filter(([, n]) => n > 0), "Anna's rows left").toEqual([]);
    expect(rowsOfUser(db(), ben.id, b.freestyleSessionIds)).toEqual(benBefore);
    for (const file of a.clipFiles) expect(existsSync(join(speechTmpDir(), file)), file).toBe(false);
    for (const file of b.clipFiles) expect(existsSync(join(speechTmpDir(), file)), file).toBe(true);
    // Her provider problem named her email; her invite kept her address after used_by was set to NULL.
    const keys = (db().prepare('SELECT problem_key FROM admin_notifications').all() as { problem_key: string }[]).map((r) => r.problem_key);
    expect(keys).toEqual([`provider_errors:${ben.id}`]);
    expect(db().prepare('SELECT email, used_by FROM invites ORDER BY id').all()).toEqual([
      { email: null, used_by: null },
      { email: 'ben@example.com', used_by: ben.id },
    ]);
    expect(JSON.stringify(db().prepare('SELECT * FROM admin_notifications, invites').all())).not.toContain('anna@example.com');
  });

  it('refuses the last Owner and leaves every row and file of theirs in place', async () => {
    const { owner } = await twoUsers();
    const o = seedEveryPerUserTable(db(), owner.id, 'O');
    const before = rowsOfUser(db(), owner.id, o.freestyleSessionIds);
    expect(code(() => deleteUser(db(), owner.id))).toBe('last_owner');
    expect(rowsOfUser(db(), owner.id, o.freestyleSessionIds)).toEqual(before);
    for (const file of o.clipFiles) expect(existsSync(join(speechTmpDir(), file))).toBe(true);
  });

  it('lets an Owner go while another active Owner remains, and answers not_found for an unknown user', async () => {
    const { owner, anna } = await twoUsers();
    db().prepare("INSERT INTO user_roles (user_id, role) VALUES (?, 'owner')").run(anna.id);
    deleteUser(db(), owner.id);
    expect(code(() => deleteUser(db(), anna.id))).toBe('last_owner');
    expect(code(() => deleteUser(db(), 'nobody'))).toBe('not_found');
  });
});
