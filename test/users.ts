import type Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import type { Role } from '@/lib/auth/roles';

export type TestUser = { id: string; email: string; name: string; roles: Role[] };

// Inserts a verified user with a password account and the given roles, the way setupOwner does (I4).
// Task 4 adds the profile row once profile carries a user_id.
export async function createTestUser(
  db: Database.Database,
  { roles = ['student'], email, name = 'Test User', password = 'test password 123' }: { roles?: Role[]; email?: string; name?: string; password?: string } = {},
): Promise<TestUser> {
  const id = randomUUID();
  const address = (email ?? `user-${id.slice(0, 8)}@example.com`).toLowerCase();
  const hash = await hashPassword(password);
  const now = new Date().toISOString();
  db.transaction(() => {
    db.prepare('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 1, ?, ?)').run(id, name, address, now, now);
    db.prepare(
      `INSERT INTO account (id, accountId, providerId, userId, password, createdAt, updatedAt) VALUES (?, ?, 'credential', ?, ?, ?, ?)`,
    ).run(randomUUID(), id, id, hash, now, now);
    const role = db.prepare('INSERT INTO user_roles (user_id, role) VALUES (?, ?)');
    for (const r of roles) role.run(id, r);
  })();
  return { id, email: address, name, roles: [...roles].sort() };
}
