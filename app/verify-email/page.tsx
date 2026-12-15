import { VerifyEmail, type VerifyState } from '@/components/auth/VerifyEmail';
import { getDb } from '@/lib/db/client';
import { isEmailSetUp } from '@/lib/services/mailService';

export const dynamic = 'force-dynamic';

// Public (proxy). Better Auth's verify endpoint (/api/auth/verify-email) checks the token, marks the email
// verified, signs the user in and redirects here with ?verified=1, or adds &error=<code> when the link is bad.
export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ verified?: string; error?: string }> }) {
  const { verified, error } = await searchParams;
  const state: VerifyState = error ? 'invalid' : verified === '1' ? 'done' : 'pending';
  return <VerifyEmail state={state} emailEnabled={isEmailSetUp(getDb())} />;
}
