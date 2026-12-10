import { redirect } from 'next/navigation';
import { SetupForm } from '@/components/auth/SetupForm';
import { isSetupDone } from '@/lib/auth/setup';

export const dynamic = 'force-dynamic';

// Public (proxy), but only while no user exists (S4: checked here, no self-fetch from the proxy).
export default function SetupPage() {
  if (isSetupDone()) redirect('/login');
  return <SetupForm />;
}
