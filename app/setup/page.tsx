import { redirect } from 'next/navigation';
import { SetupForm } from '@/components/auth/SetupForm';
import { isSetupDone } from '@/lib/auth/setup';
import { ensureSetupCode } from '@/lib/auth/setupCode';

export const dynamic = 'force-dynamic';

// Public (proxy), but only while no user exists (S4: checked here, no self-fetch from the proxy).
export default function SetupPage() {
  if (isSetupDone()) redirect('/login');
  ensureSetupCode(); // final review I1: make sure a code exists (and was logged) for the form to ask for
  return <SetupForm />;
}
