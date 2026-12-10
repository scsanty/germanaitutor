import { vi } from 'vitest';
import type { CurrentUser } from '@/lib/auth/session';
import type { Role } from '@/lib/auth/roles';
import { testUser } from './users';

// Route tests mock the session module (I4):
//   vi.mock('@/lib/auth/session', async () => (await import('@/test/session')).sessionModuleMock());
//   mockSignedIn({ id: 'u1', roles: ['student'] });
// AuthError and toAuthErrorResponse stay real, so routes map errors exactly as in production.
let current: CurrentUser | null = null;

export function mockSignedIn(user: Partial<CurrentUser> & { id: string; roles: Role[] }): CurrentUser {
  current = { email: `${user.id}@example.com`, name: user.id, ...user };
  return current;
}

export function mockSignedOut(): void {
  current = null;
}

export async function sessionModuleMock() {
  const actual = await vi.importActual<typeof import('@/lib/auth/session')>('@/lib/auth/session');
  return {
    ...actual,
    getCurrentUser: async () => current,
    requireUser: async () => actual.checkUser(current),
    requireRole: async (role: Role) => actual.checkRole(current, role),
    // Pages (S5): the same redirect and 404 as the real helpers, over the mocked user.
    requireUserPage: async (next = '/') => {
      const { redirect } = await import('next/navigation');
      const { loginUrl } = await import('@/lib/auth/nextPath');
      if (!current) redirect(loginUrl(next));
      return current as CurrentUser;
    },
    requireRolePage: async (role: Role | readonly Role[], next = '/') => {
      const { notFound, redirect } = await import('next/navigation');
      const { loginUrl } = await import('@/lib/auth/nextPath');
      if (!current) redirect(loginUrl(next));
      const allowed: readonly Role[] = typeof role === 'string' ? [role] : role;
      if (!allowed.some((r) => current!.roles.includes(r))) notFound();
      return current as CurrentUser;
    },
  };
}

// Task 5: the Owner (with every role) that admin route tests sign in as.
export const TEST_ADMIN = { id: 'admin', roles: ['owner', 'content_admin', 'student'] as Role[] };

// Task 5: route tests sign in as a real user row of `db` (the per-user rows point at it), a student by default.
export function signInAs(db: import('better-sqlite3').Database, user: { id?: string; roles?: Role[]; name?: string } = {}): CurrentUser {
  const id = user.id ?? 'test-user';
  const roles = user.roles ?? ['student'];
  testUser(db, { id, roles, name: user.name });
  return mockSignedIn({ id, roles, name: user.name ?? 'Test User' });
}
