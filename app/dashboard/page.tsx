import { redirect } from 'next/navigation';
import { requireUserPage } from '@/lib/auth/session';
import { getDb } from '@/lib/db/client';
import { createProfileService } from '@/lib/services/profileService';
import { DashboardPage } from '@/components/dashboard/DashboardPage';

export const dynamic = 'force-dynamic';

export default async function Dashboard() {
  const user = await requireUserPage('/dashboard');
  if (!createProfileService(getDb(), { userId: user.id }).getProfile().onboardingComplete) redirect('/onboarding');
  return <DashboardPage />;
}
