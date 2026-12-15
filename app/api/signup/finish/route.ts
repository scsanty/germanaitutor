import { NextResponse } from 'next/server';
import { completePendingSignup } from '@/lib/auth/signup';

export const dynamic = 'force-dynamic';

// The finish link (Task 3 re-review N2): POST { token, password } → { ok, status: 'signedIn' | 'done' } with the
// session cookie, or 400 { error: 'invalid_input', field } / 410 { error: 'link_invalid' }. Public in the proxy;
// the single-use token is the proof of the mailbox.
export async function POST(request: Request): Promise<Response> {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))
    return NextResponse.json({ error: 'invalid_input' }, { status: 415 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
  const result = await completePendingSignup({ token: body.token, password: body.password }, request.headers);
  if (!result.ok) {
    if (result.error === 'invalid_input') return NextResponse.json({ error: 'invalid_input', field: result.field }, { status: 400 });
    return NextResponse.json({ error: 'link_invalid' }, { status: 410 });
  }
  const response = NextResponse.json({ ok: true, status: result.status });
  if (result.status === 'signedIn') for (const cookie of result.cookies) response.headers.append('Set-Cookie', cookie);
  return response;
}
