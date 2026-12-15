import { redirect } from 'next/navigation';
import { requireUserPage } from '@/lib/auth/session';
import { getDb } from '@/lib/db/client';
import { createProfileService } from '@/lib/services/profileService';
import { PlacementPage } from '@/components/placement/PlacementPage';

export const dynamic = 'force-dynamic';

export default async function Placement() {
  const user = await requireUserPage('/placement');
  if (!createProfileService(getDb(), { userId: user.id }).getProfile().onboardingComplete) {
    redirect('/onboarding');
  }
  return <PlacementPage />;
}
