import type Database from 'better-sqlite3';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PER_USER_TABLES } from '@/lib/db/userScope';
import { speechTmpDir } from '@/lib/speech/clips';

// Task 9: one row in every PER_USER_TABLES table for `userId`, built from each table's columns, so a table added to
// the list later is seeded (and so checked by the deletion and export tests) without touching this file. Every text
// value is `<tag>-<table>-<column>`. Also: a Freestyle message in the user's session, a Better Auth session and
// passkey, and a speech clip file on disk for the speech_clips row. An existing row with the same key (the profile
// createTestUser made) is replaced.
// Foreign keys and CHECK constraints are off while seeding: the rows point at shared content that doesn't exist here
// and carry placeholder values. Deletion cascades from "user" still run once foreign keys are back on.
export type Seeded = { clipFiles: string[]; freestyleSessionIds: number[]; secrets: string[] };

export function seedEveryPerUserTable(db: Database.Database, userId: string, tag: string): Seeded {
  const out: Seeded = { clipFiles: [], freestyleSessionIds: [], secrets: [] };
  const ids: Record<string, number> = {};
  db.pragma('foreign_keys = OFF');
  db.pragma('ignore_check_constraints = ON');
  try {
    for (const table of PER_USER_TABLES) {
      const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string; type: string; pk: number }[];
      const auto = cols.filter((c) => c.pk > 0).length === 1 ? cols.find((c) => c.pk === 1 && /^INTEGER$/i.test(c.type)) : undefined;
      const used = cols.filter((c) => c !== auto);
      // A column pointing at another per-user table points at this user's own row there (seeded earlier in the list),
      // so a cascade from it stays within the user.
      const fks = db.prepare(`PRAGMA foreign_key_list(${table})`).all() as { from: string; table: string }[];
      const values = used.map((c) => {
        if (c.name === 'user_id') return userId;
        const parent = fks.find((f) => f.from === c.name)?.table;
        if (parent && ids[parent] !== undefined) return ids[parent];
        if (table === 'speech_clips' && c.name === 'file') return `${tag}-clip.webm`;
        return /INT|REAL|NUM/i.test(c.type) ? 1 : `${tag}-${table}-${c.name}`;
      });
      const res = db
        .prepare(`INSERT OR REPLACE INTO ${table} (${used.map((c) => `"${c.name}"`).join(', ')}) VALUES (${used.map(() => '?').join(', ')})`)
        .run(...values);
      if (auto) ids[table] = Number(res.lastInsertRowid);
      if (table === 'freestyle_sessions') out.freestyleSessionIds.push(Number(res.lastInsertRowid));
    }
    for (const sessionId of out.freestyleSessionIds) {
      db.prepare("INSERT INTO freestyle_messages (session_id, role, content, created_at) VALUES (?, 'user', ?, '2026-12-01T00:00:00.000Z')").run(
        sessionId,
        `${tag}-freestyle-message`,
      );
    }
    const now = new Date().toISOString();
    const token = `${tag}-session-token-secret`;
    db.prepare('INSERT INTO session (id, expiresAt, token, createdAt, updatedAt, userId) VALUES (?, ?, ?, ?, ?, ?)').run(`${tag}-session`, '2099-01-01T00:00:00.000Z', token, now, now, userId);
    db.prepare(
      "INSERT INTO passkey (id, publicKey, userId, credentialID, counter, deviceType, backedUp) VALUES (?, ?, ?, ?, 0, 'singleDevice', 0)",
    ).run(`${tag}-passkey`, `${tag}-passkey-public-key`, userId, `${tag}-credential-id`);
    db.prepare('INSERT INTO pending_signups (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(`${tag}-pending-hash`, userId, '2099-01-01T00:00:00.000Z');
    out.secrets.push(token, `${tag}-passkey-public-key`, `${tag}-pending-hash`, `${tag}-provider_connections-encrypted_api_key`);
  } finally {
    db.pragma('ignore_check_constraints = OFF');
    db.pragma('foreign_keys = ON');
  }
  mkdirSync(speechTmpDir(), { recursive: true });
  writeFileSync(join(speechTmpDir(), `${tag}-clip.webm`), `${tag} audio`);
  out.clipFiles.push(`${tag}-clip.webm`);
  return out;
}

// Rows of `userId` in every table of the database that names a user (user_id or userId), plus the Freestyle messages
// of the given sessions, and the user row itself.
export function rowsOfUser(db: Database.Database, userId: string, freestyleSessionIds: number[]): Record<string, number> {
  const out: Record<string, number> = {};
  const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[]).map((t) => t.name);
  for (const table of tables) {
    const cols = (db.prepare(`PRAGMA table_info("${table}")`).all() as { name: string }[]).map((c) => c.name);
    const col = cols.includes('user_id') ? 'user_id' : cols.includes('userId') ? 'userId' : null;
    if (col) out[table] = (db.prepare(`SELECT COUNT(*) AS n FROM "${table}" WHERE "${col}" = ?`).get(userId) as { n: number }).n;
  }
  out.user = (db.prepare('SELECT COUNT(*) AS n FROM "user" WHERE id = ?').get(userId) as { n: number }).n;
  out.freestyle_messages = freestyleSessionIds.length
    ? (db.prepare(`SELECT COUNT(*) AS n FROM freestyle_messages WHERE session_id IN (${freestyleSessionIds.map(() => '?').join(',')})`).get(...freestyleSessionIds) as { n: number }).n
    : 0;
  return out;
}
