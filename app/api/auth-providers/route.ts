import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { authProviders } from '@/lib/auth/providers';

// Public (proxy, exact path; S4): which sign-in buttons to show. It says only whether Google and email are set up.
export const dynamic = 'force-dynamic';

export function GET(): NextResponse {
  return NextResponse.json(authProviders(getDb()), { headers: { 'Cache-Control': 'no-store' } });
}
