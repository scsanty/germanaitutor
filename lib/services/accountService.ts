import type Database from 'better-sqlite3';
import { otherActiveOwners, rolesOf, UserAdminError } from './userAdminService';

// Account deletion (spec: Data rights; preflight S16). Shared by the Owner's user management (Task 3) and
// self-service deletion (Task 9, which adds the export and removes the user's speech files first, once
// speech_clips carries user_id).
// One synchronous BEGIN IMMEDIATE transaction counts the Owners and deletes, so the last Owner can never go. The
// app connection has foreign_keys = ON (lib/db/client.ts), so sessions, accounts, passkeys, roles and status
// cascade, and invites keep their row with created_by / used_by set to NULL.
export function deleteUser(db: Database.Database, userId: string): void {
  db.transaction(() => {
    if (!db.prepare('SELECT 1 FROM "user" WHERE id = ?').get(userId)) throw new UserAdminError('not_found');
    if (rolesOf(db, userId).includes('owner') && otherActiveOwners(db, userId) === 0) throw new UserAdminError('last_owner');
    db.prepare('DELETE FROM "user" WHERE id = ?').run(userId);
  }).immediate();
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
