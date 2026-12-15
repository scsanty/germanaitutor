import { redirect } from 'next/navigation';
import { SignupForm } from '@/components/auth/SignupForm';
import { getCurrentUser } from '@/lib/auth/session';
import { isSetupDone } from '@/lib/auth/setup';
import { getDb } from '@/lib/db/client';
import { isEmailSetUp } from '@/lib/services/mailService';
import { findInvite } from '@/lib/services/inviteService';
import { isSignupOpen } from '@/lib/services/userAdminService';

export const dynamic = 'force-dynamic';

// Public (proxy): /signup?invite=<token>, or /signup while open sign-up is on. Reading the invite never uses it;
// POST /api/signup consumes it (lib/auth/signup.ts).
export default async function SignupPage({ searchParams }: { searchParams: Promise<{ invite?: string | string[] }> }) {
  if (!isSetupDone()) redirect('/setup');
  if (await getCurrentUser()) redirect('/');
  const { invite } = await searchParams;
  const db = getDb();
  if (typeof invite === 'string' && invite) {
    const found = findInvite(db, invite);
    // The password is asked now only when the email is trusted (lib/auth/signup.ts, re-review N2).
    const askPassword = Boolean(found.invite?.email) || !isEmailSetUp(db);
    return (
      <SignupForm invite={found.status === 'ok' ? invite : undefined} inviteStatus={found.status} lockedEmail={found.invite?.email ?? undefined} askPassword={askPassword} />
    );
  }
  return <SignupForm open={isSignupOpen(db)} />;
}
