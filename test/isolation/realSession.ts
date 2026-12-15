import type Database from 'better-sqlite3';
import { getAuth } from '@/lib/auth/auth';
import type { Role } from '@/lib/auth/roles';
import { createTestUser } from '../users';

// Task 8: the isolation test signs in for real. Each user has a password account, signs in through Better Auth, and
// every route call carries that user's session cookie. Only `next/headers` is replaced (a route handler has no request
// scope outside Next), so getCurrentUser, the session row, user_roles and user_status all run for real:
//   vi.mock('next/headers', async () => (await import('@/test/isolation/realSession')).nextHeadersMock());
let cookie: string | null = null;

export type SignedInUser = { id: string; email: string; cookie: string };

export function nextHeadersMock() {
  return {
    headers: async () => new Headers(cookie ? { cookie } : {}),
    cookies: async () => ({ get: () => undefined, getAll: () => [], has: () => false }),
  };
}

export async function signUpAndSignIn(db: Database.Database, name: string, roles: Role[] = ['student']): Promise<SignedInUser> {
  const email = `${name.toLowerCase()}@example.com`;
  const password = `${name} password 1234`;
  const user = await createTestUser(db, { roles, email, name, password });
  const res = await getAuth().api.signInEmail({ body: { email, password }, asResponse: true });
  if (!res.ok) throw new Error(`sign-in failed for ${name}: ${res.status}`);
  const jar = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  if (!jar) throw new Error(`no session cookie for ${name}`);
  return { id: user.id, email, cookie: jar };
}

// The session cookie every following route call carries; null: signed out.
export function actAs(user: SignedInUser | null): void {
  cookie = user?.cookie ?? null;
}
