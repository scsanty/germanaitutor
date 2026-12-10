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
