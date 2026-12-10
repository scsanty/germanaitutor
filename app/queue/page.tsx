import { redirect } from 'next/navigation';
import { requireUserPage } from '@/lib/auth/session';
import { getDb } from '@/lib/db/client';
import { createProfileService } from '@/lib/services/profileService';
import { QueuePage } from '@/components/tutoring/QueuePage';

export const dynamic = 'force-dynamic';

export default async function Queue() {
  const user = await requireUserPage('/queue');
  if (!createProfileService(getDb(), { userId: user.id }).getProfile().onboardingComplete) {
    redirect('/onboarding');
  }
  return <QueuePage />;
}
