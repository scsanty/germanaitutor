import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { getDb } from '@/lib/db/client';
import { PER_USER_TABLES } from '@/lib/db/userScope';
import { speechTmpDir } from '@/lib/speech/clips';

// Task 8: everything of one user's that another user must not change: every PER_USER_TABLES row, the Freestyle
// messages of their sessions, their account rows, and whether each of their clip files is still on disk.
export function snapshotOf(userId: string): Record<string, unknown[]> {
  const db = getDb();
  const sorted = (rows: unknown[]) => rows.map((row) => JSON.stringify(row)).sort();
  const out: Record<string, unknown[]> = {};
  for (const table of PER_USER_TABLES) out[table] = sorted(db.prepare(`SELECT * FROM ${table} WHERE user_id = ?`).all(userId));
  out.freestyle_messages = sorted(
    db.prepare('SELECT m.* FROM freestyle_messages m JOIN freestyle_sessions s ON s.id = m.session_id WHERE s.user_id = ?').all(userId),
  );
  out.user = sorted(db.prepare('SELECT * FROM "user" WHERE id = ?').all(userId));
  out.user_roles = sorted(db.prepare('SELECT * FROM user_roles WHERE user_id = ?').all(userId));
  out.clip_files = (db.prepare('SELECT file FROM speech_clips WHERE user_id = ? AND file IS NOT NULL').all(userId) as { file: string }[])
    .map(({ file }) => `${file}:${existsSync(join(speechTmpDir(), file))}`)
    .sort();
  return out;
}

export function rowCounts(snapshot: Record<string, unknown[]>): Record<string, number> {
  return Object.fromEntries(Object.entries(snapshot).map(([k, v]) => [k, v.length]));
}

// Timestamps and durations differ between two calls of the same read; nothing else may.
export function normalize(text: string): string {
  return text.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z/g, '<time>');
}
