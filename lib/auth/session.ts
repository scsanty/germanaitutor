import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { getAuth } from './auth';
import { loginUrl } from './nextPath';
import { isRole, type Role } from './roles';

export type CurrentUser = { id: string; email: string; name: string; roles: Role[] };

// 401: not signed in. 403: signed in without the role. Routes map it with toAuthErrorResponse.
export class AuthError extends Error {
  constructor(readonly status: 401 | 403) {
    super(status === 401 ? 'unauthorized' : 'forbidden');
    this.name = 'AuthError';
  }
}

// The real session check (the proxy only sees that a cookie exists). Roles come from user_roles. A disabled user
// counts as signed out (S17), even if a session row somehow survived disableUser().
export async function getCurrentUser(): Promise<CurrentUser | null> {
  // No refresh here: a Server Component can't set cookies, so a refresh would extend the row but not the cookie,
  // and later refreshes would see a fresh row. The browser refreshes instead (components/auth/SessionRefresher).
  const session = await getAuth().api.getSession({ headers: await headers(), query: { disableRefresh: true } });
  if (!session) return null;
  const { id, email, name } = session.user;
  if (getDb().prepare('SELECT 1 FROM user_status WHERE user_id = ?').get(id)) return null;
  const rows = getDb().prepare('SELECT role FROM user_roles WHERE user_id = ? ORDER BY role').all(id) as { role: string }[];
  return { id, email, name, roles: rows.map((r) => r.role).filter(isRole) };
}

// Pure checks, shared with the test session mock (test/session.ts).
export function checkUser(user: CurrentUser | null): CurrentUser {
  if (!user) throw new AuthError(401);
  return user;
}

export function checkRole(user: CurrentUser | null, role: Role): CurrentUser {
  const signedIn = checkUser(user);
  if (!signedIn.roles.includes(role)) throw new AuthError(403);
  return signedIn;
}

export async function requireUser(): Promise<CurrentUser> {
  return checkUser(await getCurrentUser());
}

export async function requireRole(role: Role): Promise<CurrentUser> {
  return checkRole(await getCurrentUser(), role);
}

export function toAuthErrorResponse(err: unknown): NextResponse | null {
  if (!(err instanceof AuthError)) return null;
  return NextResponse.json({ error: err.message }, { status: err.status, headers: { 'Cache-Control': 'no-store' } });
}

// S5: server pages check the real session (an expired cookie passes the proxy) and send the visitor to sign in.
export async function requireUserPage(next = '/'): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(loginUrl(next));
  return user;
}

// A signed-in user without the role sees a 404, so the page doesn't reveal that it exists. Several roles: any of them.
export async function requireRolePage(role: Role | readonly Role[], next = '/'): Promise<CurrentUser> {
  const user = await requireUserPage(next);
  const allowed: readonly Role[] = typeof role === 'string' ? [role] : role;
  if (!allowed.some((r) => user.roles.includes(r))) notFound();
  return user;
}
