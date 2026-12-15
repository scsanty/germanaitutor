import type Database from 'better-sqlite3';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { appUrl } from '@/lib/auth/appUrl';
import { sendInviteEmail } from '@/lib/auth/authEmail';
import { ROLES, isRole, type Role } from '@/lib/auth/roles';
import { isEmail } from '@/lib/auth/rules';
import { isEmailSetUp } from './mailService';

// Invites (spec: Accounts; plan 8 Task 3). A token is 32 random bytes (base64url in the link); only its SHA-256 is
// stored. One atomic UPDATE marks an invite used before the account is created (preflight B9), so of two
// simultaneous sign-ups with one token exactly one gets past consumeInvite.

export const DEFAULT_INVITE_DAYS = 7;
export const MAX_INVITE_DAYS = 30;

export class InviteInputError extends Error {
  constructor(readonly field: 'email' | 'roles' | 'expiresInDays', message: string) {
    super(message);
    this.name = 'InviteInputError';
  }
}

export type Invite = { id: string; email: string | null; roles: Role[] };
export type InviteStatus = 'ok' | 'invalid' | 'used' | 'expired';
export type PendingInvite = Invite & { createdAt: string; expiresAt: string };

type Row = { id: string; email: string | null; roles: string; created_at: string; expires_at: string; used_at: string | null };

export const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');

// Every invite carries student; the order is fixed so stored and compared values match.
export function normalizeRoles(roles: unknown): Role[] {
  if (!Array.isArray(roles) || !roles.every(isRole)) throw new InviteInputError('roles', 'Unknown role');
  const set = new Set<Role>([...roles, 'student']);
  return ROLES.filter((r) => set.has(r)).sort();
}

const parseRoles = (json: string): Role[] => (JSON.parse(json) as unknown[]).filter(isRole);
const toInvite = (row: Row): Invite => ({ id: row.id, email: row.email, roles: parseRoles(row.roles) });

export async function createInvite(
  db: Database.Database,
  input: { email?: string | null; roles: Role[]; expiresInDays?: number; createdBy: string },
): Promise<{ id: string; url: string; expiresAt: string; emailed: boolean; emailError?: string }> {
  const email = input.email?.trim() ? input.email.trim().toLowerCase() : null;
  if (email !== null && !isEmail(email)) throw new InviteInputError('email', 'Enter a valid email address');
  const roles = normalizeRoles(input.roles);
  const days = input.expiresInDays ?? DEFAULT_INVITE_DAYS;
  if (!Number.isInteger(days) || days < 1 || days > MAX_INVITE_DAYS)
    throw new InviteInputError('expiresInDays', `The expiry must be 1 to ${MAX_INVITE_DAYS} days`);

  const token = randomBytes(32).toString('base64url');
  const id = randomUUID();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + days * 86_400_000).toISOString();
  db.prepare('INSERT INTO invites (id, token_hash, email, roles, created_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
    id, hashToken(token), email, JSON.stringify(roles), input.createdBy, now.toISOString(), expiresAt,
  );
  const url = `${appUrl()}/signup?invite=${token}`;
  if (!email || !isEmailSetUp(db)) return { id, url, expiresAt, emailed: false };
  try {
    await sendInviteEmail(email, url);
    return { id, url, expiresAt, emailed: true };
  } catch (err) {
    return { id, url, expiresAt, emailed: false, emailError: (err instanceof Error ? err.message : String(err)).slice(0, 500) };
  }
}

// Read-only: what the sign-up page shows for a link. It never marks anything used.
export function findInvite(db: Database.Database, token: string, now = new Date()): { status: InviteStatus; invite?: Invite } {
  if (!token) return { status: 'invalid' };
  const row = db.prepare('SELECT * FROM invites WHERE token_hash = ?').get(hashToken(token)) as Row | undefined;
  if (!row) return { status: 'invalid' };
  if (row.used_at) return { status: 'used' };
  if (row.expires_at <= now.toISOString()) return { status: 'expired' };
  return { status: 'ok', invite: toInvite(row) };
}

// B9 step 1: one statement checks and marks, so two concurrent callers can't both get the invite.
export function consumeInvite(db: Database.Database, token: string, now = new Date()): Invite | null {
  if (!token) return null;
  const at = now.toISOString();
  const row = db
    .prepare('UPDATE invites SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ? RETURNING *')
    .get(at, hashToken(token), at) as Row | undefined;
  return row ? toInvite(row) : null;
}

// B9 step 4, once the account exists.
export function markInviteUsedBy(db: Database.Database, inviteId: string, userId: string): void {
  db.prepare('UPDATE invites SET used_by = ? WHERE id = ?').run(userId, inviteId);
}

export function listPendingInvites(db: Database.Database, now = new Date()): PendingInvite[] {
  const rows = db
    .prepare('SELECT * FROM invites WHERE used_at IS NULL AND expires_at > ? ORDER BY created_at DESC')
    .all(now.toISOString()) as Row[];
  return rows.map((row) => ({ ...toInvite(row), createdAt: row.created_at, expiresAt: row.expires_at }));
}

// Deletes an unused invite, so a leaked link stops working. A used one stays as history.
export function revokeInvite(db: Database.Database, id: string): boolean {
  return db.prepare('DELETE FROM invites WHERE id = ? AND used_at IS NULL').run(id).changes === 1;
}
