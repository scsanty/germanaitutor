import { headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { getAuth } from '@/lib/auth/auth';
import { guardUser } from '@/lib/auth/routeGuard';
import { getDb } from '@/lib/db/client';
import { deleteUser } from '@/lib/services/accountService';
import { UserAdminError } from '@/lib/services/userAdminService';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

// GET → { id, email, name, roles } of the signed-in user (preflight S8), read from the real session and user_roles.
export async function GET() {
  const user = await guardUser();
  if (user instanceof Response) return user;
  return json({ id: user.id, email: user.email, name: user.name, roles: user.roles });
}

// DELETE { email } → { ok }: deletes the signed-in user's own account (spec: Data rights; preflight S16). Only the
// session decides whose account it is; any id in the body is ignored. The typed email must match the account's
// (trimmed, any case), or 400 email_mismatch. The last Owner gets 409 last_owner. On success every row and speech file
// of the user is gone (lib/services/accountService.ts), their sessions with them, and the answer expires the cookies.
export async function DELETE(request: Request) {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const typed = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (typed !== user.email.toLowerCase()) {
    return json({ error: 'The email does not match your account', code: 'email_mismatch' }, 400);
  }
  try {
    deleteUser(getDb(), user.id);
  } catch (err) {
    if (err instanceof UserAdminError && err.code === 'last_owner') return json({ error: err.message, code: 'last_owner' }, 409);
    if (err instanceof UserAdminError && err.code === 'not_found') return json({ error: 'unauthorized' }, 401);
    throw err;
  }
  const res = json({ ok: true });
  // The session row went with the user; Better Auth's sign-out still expires its cookies in the browser.
  try {
    const out = await getAuth().api.signOut({ headers: await headers(), asResponse: true });
    for (const cookie of out.headers.getSetCookie()) res.headers.append('Set-Cookie', cookie);
  } catch (err) {
    console.error('Account deletion: could not expire the session cookie:', err);
  }
  return res;
}
