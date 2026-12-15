import type Database from 'better-sqlite3';
import { rmSync } from 'node:fs';
import { basename, join } from 'node:path';
import { PER_USER_TABLES } from '../db/userScope';
import { speechTmpDir } from '../speech/clips';
import { otherActiveOwners, rolesOf, UserAdminError } from './userAdminService';

// Account deletion (spec: Data rights; preflight S16). Shared by the Owner's user management (Task 3) and
// self-service deletion (Task 9: DELETE /api/me).
// One synchronous BEGIN IMMEDIATE transaction counts the Owners and deletes, so the last Owner can never go.
// Every PER_USER_TABLES table is emptied of the user's rows explicitly (Freestyle messages through their sessions), so a
// table whose upgraded user_id column lacks the cascade still can't keep anything; then the "user" row goes, and with
// foreign_keys = ON (lib/db/client.ts) sessions, accounts, passkeys, roles, status and pending sign-ups cascade.
// Invites keep their row with created_by / used_by set to NULL; the address of an invite they used is cleared, and the
// admin notice about their own AI key (S11, it names their email) is removed.
// Their speech files are removed after the commit (a refused or failed deletion keeps them). Listening audio, AI pool
// items and other shared content they caused stay: they are not theirs (spec: Data rights). Their certificates are
// rows, so the public verify URL of each answers 404 from now on (S13).
export function deleteUser(db: Database.Database, userId: string, { speechDir = speechTmpDir() }: { speechDir?: string } = {}): void {
  const files = db.transaction(() => {
    if (!db.prepare('SELECT 1 FROM "user" WHERE id = ?').get(userId)) throw new UserAdminError('not_found');
    if (rolesOf(db, userId).includes('owner') && otherActiveOwners(db, userId) === 0) throw new UserAdminError('last_owner');
    const clips = db.prepare('SELECT file FROM speech_clips WHERE user_id = ? AND file IS NOT NULL').all(userId) as { file: string }[];
    db.prepare('DELETE FROM freestyle_messages WHERE session_id IN (SELECT id FROM freestyle_sessions WHERE user_id = ?)').run(userId);
    for (const table of PER_USER_TABLES) db.prepare(`DELETE FROM ${table} WHERE user_id = ?`).run(userId);
    db.prepare('UPDATE invites SET email = NULL WHERE used_by = ?').run(userId);
    db.prepare('DELETE FROM admin_notifications WHERE problem_key = ?').run(`provider_errors:${userId}`);
    db.prepare('DELETE FROM "user" WHERE id = ?').run(userId);
    return clips.map((c) => c.file);
  }).immediate();
  for (const file of files) {
    // Clip names are made by the app (speechClipService); basename keeps a damaged row inside the folder.
    if (basename(file) !== file) continue;
    try {
      rmSync(join(speechDir, file), { force: true });
    } catch (err) {
      console.error('Account deletion: could not remove a speech file:', err);
    }
  }
}

// Task 3 review I2. A pending account's links last 24 h from when each was sent (lib/auth/pendingSignup.ts), and
// every link sent touches updatedAt; an account unverified 24 h after its latest link can never be finished, so it
// is removed: by the worker's health tick and lazily at each sign-up. Nobody could sign in to it.
export const VERIFICATION_WINDOW_MS = 24 * 60 * 60_000;

export function purgeUnverified(db: Database.Database, now = new Date()): number {
  const cutoff = new Date(now.getTime() - VERIFICATION_WINDOW_MS).toISOString();
  return db.prepare('DELETE FROM "user" WHERE emailVerified = 0 AND updatedAt < ?').run(cutoff).changes;
}

// A sign-up through an invite that is already trusted (bound to the email, or SMTP off: created verified) replaces
// an unverified account for that address: the pending account and its links go (cascade), so a squatter can't keep
// the address. Unproven sign-ups never delete: they reuse the pending account (lib/auth/pendingSignup.ts).
export function replaceUnverified(db: Database.Database, email: string): boolean {
  return db.prepare('DELETE FROM "user" WHERE email = ? AND emailVerified = 0').run(email).changes > 0;
}
