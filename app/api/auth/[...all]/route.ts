import { getAuth } from '@/lib/auth/auth';

// Better Auth's endpoints (sign-in, sign-out, session, and Task 2's passkey and magic link). getAuth() is called
// per request, never at import, so `next build` doesn't open the database (preflight B6).
export const dynamic = 'force-dynamic';

export function GET(request: Request): Promise<Response> {
  return getAuth().handler(request);
}

export function POST(request: Request): Promise<Response> {
  return getAuth().handler(request);
}
