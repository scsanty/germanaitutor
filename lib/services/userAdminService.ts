import type Database from 'better-sqlite3';
import { ROLES, isRole, type Role } from '@/lib/auth/roles';
import { getSetting, setSetting } from './appSettings';
import { isEmailSetUp } from './mailService';

// User management for the Owner (spec: Accounts; plan 8 Task 3). Every change runs in one synchronous
// BEGIN IMMEDIATE transaction that re-reads the actor's roles and counts the Owners, so two concurrent demotions
// can't both pass the "one Owner remains" check (Review Focus 4).

export type UserAdminErrorCode = 'not_found' | 'not_owner' | 'last_owner' | 'self' | 'invalid_roles' | 'email_not_set_up';

const MESSAGES: Record<UserAdminErrorCode, string> = {
  not_found: 'No such user',
  not_owner: 'Only an Owner can do this',
  last_owner: 'At least one Owner must remain. Make someone else an Owner first.',
  self: 'You cannot do this to your own account',
  invalid_roles: 'Unknown role',
  email_not_set_up: 'Set up email (SMTP) first: open sign-up needs it to verify addresses',
};

export class UserAdminError extends Error {
  constructor(readonly code: UserAdminErrorCode) {
    super(MESSAGES[code]);
    this.name = 'UserAdminError';
  }
}

export type AdminUser = { id: string; email: string; name: string; roles: Role[]; verified: boolean; disabled: boolean; lastSignIn: string | null; createdAt: string };

export function listUsers(db: Database.Database): AdminUser[] {
  const rows = db
    .prepare(
      `SELECT u.id, u.email, u.name, u.createdAt, u.emailVerified,
              (SELECT group_concat(role) FROM user_roles r WHERE r.user_id = u.id) AS roles,
              EXISTS (SELECT 1 FROM user_status st WHERE st.user_id = u.id) AS disabled,
              (SELECT MAX(s.createdAt) FROM session s WHERE s.userId = u.id) AS lastSignIn
       FROM "user" u ORDER BY u.createdAt, u.email`,
    )
    .all() as { id: string; email: string; name: string; createdAt: string; emailVerified: number; roles: string | null; disabled: number; lastSignIn: string | null }[];
  return rows.map((r) => ({
    id: r.id, email: r.email, name: r.name, createdAt: r.createdAt, lastSignIn: r.lastSignIn, disabled: r.disabled === 1, verified: r.emailVerified === 1,
    roles: (r.roles ?? '').split(',').filter(isRole).sort(),
  }));
}

export const rolesOf = (db: Database.Database, userId: string): Role[] =>
  (db.prepare('SELECT role FROM user_roles WHERE user_id = ? ORDER BY role').all(userId) as { role: string }[]).map((r) => r.role).filter(isRole);

export const isDisabled = (db: Database.Database, userId: string): boolean =>
  db.prepare('SELECT 1 FROM user_status WHERE user_id = ?').get(userId) !== undefined;

const userExists = (db: Database.Database, userId: string) => db.prepare('SELECT 1 FROM "user" WHERE id = ?').get(userId) !== undefined;

// Owners who can still sign in (verified, not disabled), other than `excluding`.
export function otherActiveOwners(db: Database.Database, excluding: string): number {
  const row = db
    .prepare(`SELECT COUNT(*) AS n FROM user_roles r JOIN "user" u ON u.id = r.user_id
      WHERE r.role = 'owner' AND r.user_id <> ? AND u.emailVerified = 1
        AND NOT EXISTS (SELECT 1 FROM user_status st WHERE st.user_id = r.user_id)`)
    .get(excluding) as { n: number };
  return row.n;
}

// Inside the transaction: the actor must be an Owner who isn't disabled, whatever the route already checked.
function assertActiveOwner(db: Database.Database, actorId: string): void {
  if (!rolesOf(db, actorId).includes('owner') || isDisabled(db, actorId)) throw new UserAdminError('not_owner');
}

export function setRoles(db: Database.Database, { actorId, userId, roles }: { actorId: string; userId: string; roles: unknown }): Role[] {
  if (!Array.isArray(roles) || !roles.every(isRole)) throw new UserAdminError('invalid_roles');
  const wanted = new Set<Role>([...roles, 'student']);
  const next = ROLES.filter((r) => wanted.has(r)).sort();
  return db.transaction(() => {
    assertActiveOwner(db, actorId);
    if (!userExists(db, userId)) throw new UserAdminError('not_found');
    const current = rolesOf(db, userId);
    // Nobody adds a role to themselves (an Owner already holds them all; this keeps it true if that ever changes).
    if (actorId === userId && next.some((r) => !current.includes(r))) throw new UserAdminError('self');
    if (current.includes('owner') && !next.includes('owner') && otherActiveOwners(db, userId) === 0) throw new UserAdminError('last_owner');
    db.prepare('DELETE FROM user_roles WHERE user_id = ?').run(userId);
    const add = db.prepare('INSERT INTO user_roles (user_id, role) VALUES (?, ?)');
    for (const r of next) add.run(userId, r);
    return next;
  }).immediate();
}

// S17: a disabled user gets no new session (auth.ts session.create.before), and every existing one is deleted
// here, so the next request is signed out (getCurrentUser also checks user_status).
export function disableUser(db: Database.Database, { actorId, userId }: { actorId: string; userId: string }): void {
  db.transaction(() => {
    assertActiveOwner(db, actorId);
    if (actorId === userId) throw new UserAdminError('self');
    if (!userExists(db, userId)) throw new UserAdminError('not_found');
    if (rolesOf(db, userId).includes('owner') && otherActiveOwners(db, userId) === 0) throw new UserAdminError('last_owner');
    db.prepare('INSERT OR IGNORE INTO user_status (user_id, disabled_at) VALUES (?, ?)').run(userId, new Date().toISOString());
    db.prepare('DELETE FROM session WHERE userId = ?').run(userId);
  }).immediate();
}

export function enableUser(db: Database.Database, { actorId, userId }: { actorId: string; userId: string }): void {
  db.transaction(() => {
    assertActiveOwner(db, actorId);
    if (!userExists(db, userId)) throw new UserAdminError('not_found');
    db.prepare('DELETE FROM user_status WHERE user_id = ?').run(userId);
  }).immediate();
}

// app_settings.signup_open (I12). It counts as closed while email isn't set up: open sign-up must verify addresses
// (B9), and Better Auth's sign-up email would fail without SMTP.
const SIGNUP_KEY = 'signup_open';

export const isSignupSwitchOn = (db: Database.Database): boolean => getSetting(db, SIGNUP_KEY) === 'true';
export const isSignupOpen = (db: Database.Database): boolean => isSignupSwitchOn(db) && isEmailSetUp(db);

export function setSignupOpen(db: Database.Database, open: boolean): void {
  if (open && !isEmailSetUp(db)) throw new UserAdminError('email_not_set_up');
  setSetting(db, SIGNUP_KEY, open ? 'true' : 'false');
}
