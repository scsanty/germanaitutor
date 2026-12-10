import { vi } from 'vitest';
import type { CurrentUser } from '@/lib/auth/session';
import type { Role } from '@/lib/auth/roles';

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
  };
}
