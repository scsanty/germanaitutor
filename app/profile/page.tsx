import { redirect } from 'next/navigation';
import { requireUserPage } from '@/lib/auth/session';
import { getDb } from '@/lib/db/client';
import { createProfileService } from '@/lib/services/profileService';
import { ProfilePage } from '@/components/profile/ProfilePage';

export const dynamic = 'force-dynamic';

export default async function Profile() {
  const user = await requireUserPage('/profile');
  if (!createProfileService(getDb(), { userId: user.id }).getProfile().onboardingComplete) redirect('/onboarding');
  return <ProfilePage />;
}
