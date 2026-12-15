import { NextResponse } from 'next/server';
import { signUp, type SignupError } from '@/lib/auth/signup';

export const dynamic = 'force-dynamic';

const STATUS: Record<SignupError, number> = {
  signup_closed: 403, invite_invalid: 404, invite_used: 409, invite_expired: 410, invite_email_mismatch: 400, email_taken: 409, failed: 400,
};

// Sign-up (spec: Accounts; preflight B9): POST { invite?, email, password, name } → { ok, status: 'signedIn' |
// 'verify' } with the session cookie when signed in, or { error }. Public in the proxy; lib/auth/signup.ts decides
// whether an account may be created (a valid invite, or open sign-up while it is on).
export async function POST(request: Request): Promise<Response> {
  // JSON only, as /api/setup: a cross-site simple POST can't use someone's invite link from another page.
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))
    return NextResponse.json({ error: 'invalid_input' }, { status: 415 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
  const result = await signUp({ invite: body.invite, email: body.email, password: body.password, name: body.name }, request.headers);
  if (!result.ok) {
    if (result.error === 'invalid_input') return NextResponse.json({ error: 'invalid_input', field: result.field }, { status: 400 });
    return NextResponse.json({ error: result.error }, { status: STATUS[result.error] });
  }
  const response = NextResponse.json({ ok: true, status: result.status });
  if (result.status === 'signedIn') for (const cookie of result.cookies) response.headers.append('Set-Cookie', cookie);
  return response;
}
