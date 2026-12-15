import type Database from 'better-sqlite3';
import { randomBytes, randomUUID } from 'node:crypto';
import { hashToken, markInviteUsedBy } from '@/lib/services/inviteService';
import { VERIFICATION_WINDOW_MS } from '@/lib/services/accountService';
import { sendFinishLinkEmail } from './authEmail';
import type { Role } from './roles';
import { takeVerificationMail } from './signupLimits';

// Task 3 re-review N2: no password is accepted before the email is proven. A sign-up whose email isn't proven yet
// (open sign-up; an unbound invite while SMTP is on) makes a pending account with NO credential, and mails a
// single-use link. Opening it proves the mailbox, and the person chooses the password there, in one step
// (completePendingSignup in lib/auth/signup.ts). So whoever controls the mailbox sets the only password, whatever
// order a squatter and the real person sign up in.

// Makes or reuses the pending account for the address. Reuse changes only the name and the roles (added, never
// removed) and strips any credential a legacy pending account had; it never sets one. Returns null when a verified
// account already holds the address. One synchronous transaction.
export function createPendingAccount(
  db: Database.Database,
  { email, name, roles, inviteId }: { email: string; name: string; roles: Role[]; inviteId?: string },
): string | null {
  return db.transaction(() => {
    const existing = db.prepare('SELECT id, emailVerified FROM "user" WHERE email = ?').get(email) as { id: string; emailVerified: number } | undefined;
    if (existing?.emailVerified) return null;
    const now = new Date().toISOString();
    const id = existing?.id ?? randomUUID();
    if (existing) {
      db.prepare('UPDATE "user" SET name = ?, updatedAt = ? WHERE id = ?').run(name, now, id);
      db.prepare(`DELETE FROM account WHERE userId = ? AND providerId = 'credential'`).run(id);
      db.prepare('DELETE FROM session WHERE userId = ?').run(id);
    } else {
      db.prepare('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 0, ?, ?)').run(id, name, email, now, now);
    }
    const add = db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role) VALUES (?, ?)');
    for (const role of new Set<Role>([...roles, 'student'])) add.run(id, role);
    if (inviteId) markInviteUsedBy(db, inviteId, id);
    return id;
  }).immediate();
}

// Mails a new finish link, subject to the mail limits (signupLimits). Every link sent restarts the 24 h window the
// purge uses (updatedAt). Earlier links stay valid until they expire: none of them carries a credential.
export function issueFinishLink(db: Database.Database, userId: string, email: string, opts: { bypassCooldown?: boolean } = {}): boolean {
  if (!takeVerificationMail(email, opts)) return false;
  const token = randomBytes(32).toString('base64url');
  const now = Date.now();
  db.prepare('INSERT INTO pending_signups (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(
    hashToken(token), userId, new Date(now + VERIFICATION_WINDOW_MS).toISOString(),
  );
  db.prepare('UPDATE "user" SET updatedAt = ? WHERE id = ?').run(new Date(now).toISOString(), userId);
  sendFinishLinkEmail(email, token);
  return true;
}

// Consumes the token and, in the same transaction, sets the password and marks the email verified. Single use:
// every token of that account is deleted. Null when the token is unknown, expired, or the account is gone or
// already verified.
export function finishPendingAccount(db: Database.Database, token: string, passwordHash: string): { id: string; email: string } | null {
  if (!token) return null;
  return db.transaction(() => {
    const row = db.prepare('DELETE FROM pending_signups WHERE token_hash = ? RETURNING user_id, expires_at').get(hashToken(token)) as
      | { user_id: string; expires_at: string }
      | undefined;
    if (!row || row.expires_at <= new Date().toISOString()) return null;
    const user = db.prepare('SELECT id, email, emailVerified FROM "user" WHERE id = ?').get(row.user_id) as { id: string; email: string; emailVerified: number } | undefined;
    if (!user || user.emailVerified) return null;
    const now = new Date().toISOString();
    db.prepare(`DELETE FROM account WHERE userId = ? AND providerId = 'credential'`).run(user.id);
    db.prepare(`INSERT INTO account (id, accountId, providerId, userId, password, createdAt, updatedAt) VALUES (?, ?, 'credential', ?, ?, ?, ?)`).run(
      randomUUID(), user.id, user.id, passwordHash, now, now,
    );
    db.prepare('UPDATE "user" SET emailVerified = 1, updatedAt = ? WHERE id = ?').run(now, user.id);
    db.prepare('DELETE FROM pending_signups WHERE user_id = ?').run(user.id);
    db.prepare('DELETE FROM session WHERE userId = ?').run(user.id);
    return { id: user.id, email: user.email };
  }).immediate();
}
