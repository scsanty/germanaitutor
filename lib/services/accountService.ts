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

// Task 3 review I2. Better Auth's verification links last 24 h (lib/auth/auth.ts emailVerification.expiresIn); an
// account still unverified after that can never be verified by its link, so it is removed: by the worker's health
// tick and lazily at each sign-up. Nobody could ever sign in to it (sign-in needs a verified email).
export const VERIFICATION_WINDOW_MS = 24 * 60 * 60_000;

export function purgeUnverified(db: Database.Database, now = new Date()): number {
  const cutoff = new Date(now.getTime() - VERIFICATION_WINDOW_MS).toISOString();
  return db.prepare('DELETE FROM "user" WHERE emailVerified = 0 AND createdAt < ?').run(cutoff).changes;
}

// A new sign-up or invite for an address held only by an unverified account replaces it (review I2): the pending
// account, its password, sessions and passkeys go (cascade), and the new account gets a new id, so every link
// mailed for the old one is refused (Better Auth binds the verification token to the user id). A squatter can't
// keep an address, and the person who owns the mailbox verifies the account with their own password.
export function replaceUnverified(db: Database.Database, email: string): boolean {
  return db.prepare('DELETE FROM "user" WHERE email = ? AND emailVerified = 0').run(email).changes > 0;
}
