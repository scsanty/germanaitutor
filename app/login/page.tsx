import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/auth/LoginForm';
import { getCurrentUser } from '@/lib/auth/session';
import { isSetupDone } from '@/lib/auth/setup';
import { safeNext } from '@/lib/auth/nextPath';

export const dynamic = 'force-dynamic';

// Public (proxy). A fresh install with no users goes to /setup; a signed-in visitor goes straight on.
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  if (!isSetupDone()) redirect('/setup');
  const { next } = await searchParams;
  const target = safeNext(typeof next === 'string' ? next : undefined);
  if (await getCurrentUser()) redirect(target);
  return <LoginForm next={target} />;
}
