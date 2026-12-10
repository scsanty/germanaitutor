import { NextResponse } from 'next/server';
import { requireRole, toAuthErrorResponse, type CurrentUser } from '@/lib/auth/session';
import { InviteInputError } from '@/lib/services/inviteService';
import { UserAdminError, type UserAdminErrorCode } from '@/lib/services/userAdminService';

// Owner-only admin routes (users, invites, the sign-up switch; preflight S8). The role is checked server-side on
// every request through the real session (requireRole re-reads user_roles and user_status), never from the client.
// Admin errors are English: { error: code, message }.
const STATUS: Record<UserAdminErrorCode, number> = {
  not_found: 404, not_owner: 403, last_owner: 409, self: 409, invalid_roles: 400, email_not_set_up: 409,
};

const NO_STORE = { 'Cache-Control': 'no-store' };

export async function asOwner(run: (owner: CurrentUser) => Promise<Response> | Response): Promise<Response> {
  try {
    const owner = await requireRole('owner');
    return await run(owner);
  } catch (err) {
    const auth = toAuthErrorResponse(err);
    if (auth) return auth;
    if (err instanceof UserAdminError) return NextResponse.json({ error: err.code, message: err.message }, { status: STATUS[err.code], headers: NO_STORE });
    if (err instanceof InviteInputError)
      return NextResponse.json({ error: 'invalid_input', field: err.field, message: err.message }, { status: 400, headers: NO_STORE });
    throw err;
  }
}

export const ownerJson = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

// Changes take JSON only: a cross-site form can't send application/json without a CORS preflight (as /api/setup).
export async function readJsonBody(request: Request): Promise<Record<string, unknown> | Response> {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))
    return ownerJson({ error: 'invalid_input', message: 'Send JSON' }, 415);
  const body = await request.json().catch(() => null);
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return ownerJson({ error: 'invalid_input', message: 'Send a JSON object' }, 400);
  return body as Record<string, unknown>;
}
