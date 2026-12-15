import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/auth/LoginForm';
import { getCurrentUser } from '@/lib/auth/session';
import { isSetupDone } from '@/lib/auth/setup';
import { safeNext } from '@/lib/auth/nextPath';
import { authProviders } from '@/lib/auth/providers';
import { getDb } from '@/lib/db/client';
import { isSignupOpen } from '@/lib/services/userAdminService';

export const dynamic = 'force-dynamic';

type Search = { next?: string | string[]; failed?: string | string[] };

// Public (proxy). A fresh install with no users goes to /setup; a signed-in visitor goes straight on. `failed`
// comes back from a magic link or Google sign-in that didn't work.
export default async function LoginPage({ searchParams }: { searchParams: Promise<Search> }) {
  if (!isSetupDone()) redirect('/setup');
  const { next, failed } = await searchParams;
  const target = safeNext(typeof next === 'string' ? next : undefined);
  if (await getCurrentUser()) redirect(target);
  const failure = failed === 'google' || failed === 'magic-link' ? failed : undefined;
  return <LoginForm next={target} providers={authProviders(getDb())} failed={failure} signupOpen={isSignupOpen(getDb())} />;
}
