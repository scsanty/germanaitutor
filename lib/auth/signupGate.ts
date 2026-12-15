import { AsyncLocalStorage } from 'node:async_hooks';
import type Database from 'better-sqlite3';
import { markInviteUsedBy } from '@/lib/services/inviteService';
import type { Role } from './roles';

// Preflight B9 step 2-4: Better Auth may create a user only inside a sign-up that /api/signup (lib/auth/signup.ts)
// has already allowed: a consumed invite, or open sign-up. The allowance travels in AsyncLocalStorage through
// signUpEmail into the database hooks (lib/auth/auth.ts), which refuse every other creation: Google, magic links,
// passkeys and a direct POST to Better Auth's sign-up endpoint.
export type SignupGate = {
  email: string; // normalized; the only address this gate lets through
  mode: 'invite' | 'open';
  inviteId?: string;
  roles: Role[];
  verified: boolean; // N6 / B9: an invite that named the email, or one used while SMTP is off
  used?: boolean; // one account per gate
  createdUserId?: string; // set once the account and its roles exist
};

// Process-wide, like the auth instance: the route and the hooks may sit in different bundle copies.
const KEY = Symbol.for('nadoch.signupGate');
function storage(): AsyncLocalStorage<SignupGate> {
  const g = globalThis as typeof globalThis & { [KEY]?: AsyncLocalStorage<SignupGate> };
  return (g[KEY] ??= new AsyncLocalStorage<SignupGate>());
}

export function runSignupGate<T>(gate: SignupGate, fn: () => Promise<T>): Promise<T> {
  return storage().run(gate, fn);
}

export function currentSignupGate(): SignupGate | undefined {
  return storage().getStore();
}

// user.create.before: claims the gate for this address (once) and says whether the account starts verified.
// Returns null when the creation must be refused.
export function claimSignupGate(email: unknown, isOpen: () => boolean): SignupGate | null {
  const gate = currentSignupGate();
  if (!gate || gate.used || typeof email !== 'string' || email.trim().toLowerCase() !== gate.email) return null;
  if (gate.mode === 'open' && !isOpen()) return null;
  gate.used = true;
  return gate;
}

// user.create.after (Better Auth runs it after its transaction commits): the roles, and the invite's used_by, in
// one transaction on the app connection.
export function finishSignup(db: Database.Database, userId: string): void {
  const gate = currentSignupGate();
  if (!gate?.used || gate.createdUserId) return;
  db.transaction(() => {
    const add = db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role) VALUES (?, ?)');
    for (const role of new Set<Role>([...gate.roles, 'student'])) add.run(userId, role);
    if (gate.inviteId) markInviteUsedBy(db, gate.inviteId, userId);
  })();
  gate.createdUserId = userId;
}
