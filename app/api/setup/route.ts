import { NextResponse } from 'next/server';
import { getAuth } from '@/lib/auth/auth';
import { isSetupDone, setupOwner, SetupDoneError, SetupInputError } from '@/lib/auth/setup';
import { checkSetupCode, removeSetupCode } from '@/lib/auth/setupCode';
import { clientIp } from '@/lib/auth/clientIp';

export const dynamic = 'force-dynamic';

// First-run setup (spec: Accounts). Public in the proxy, but only ever creates the first user: setupOwner refuses
// once any user exists, and (final review I1) only with the one-time setup code from the server log or
// <data dir>/setup-code, so another tailnet member can't claim Owner after a reset or a zero-user restore. After the commit the Owner is signed in, and Better Auth's session cookie is passed on.
export async function POST(request: Request): Promise<Response> {
  // JSON only: a cross-site page can't send application/json without a CORS preflight, which this route never
  // answers, so it can't race the Owner to a fresh install with a simple text/plain or form POST.
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))
    return NextResponse.json({ error: 'invalid_input' }, { status: 415 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
  if (isSetupDone()) return NextResponse.json({ error: 'setup_done' }, { status: 409 });
  const code = checkSetupCode(body.setupCode, clientIp(request.headers));
  if (code === 'limited') return NextResponse.json({ error: 'too_many_attempts' }, { status: 429 });
  if (code === 'wrong') return NextResponse.json({ error: 'setup_code' }, { status: 403 });
  let email: string;
  try {
    ({ email } = await setupOwner({ email: body.email, password: body.password, name: body.name }));
    removeSetupCode(); // consumed: the Owner exists now
  } catch (err) {
    if (err instanceof SetupDoneError) return NextResponse.json({ error: 'setup_done' }, { status: 409 });
    if (err instanceof SetupInputError) return NextResponse.json({ error: 'invalid_input', field: err.field }, { status: 400 });
    throw err;
  }
  const signIn = await getAuth().api.signInEmail({ body: { email, password: String(body.password) }, headers: request.headers, asResponse: true });
  const response = NextResponse.json({ ok: true, signedIn: signIn.ok });
  if (signIn.ok) for (const cookie of signIn.headers.getSetCookie()) response.headers.append('Set-Cookie', cookie);
  return response;
}
