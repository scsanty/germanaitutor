import { redirect } from 'next/navigation';
import { requireUserPage } from '@/lib/auth/session';
import { getDb } from '@/lib/db/client';
import { createProfileService } from '@/lib/services/profileService';
import { TestOutPage } from '@/components/tutoring/TestOutPage';

export const dynamic = 'force-dynamic';

export default async function MilestoneTestOut(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const user = await requireUserPage(`/milestone/${encodeURIComponent(params.id)}/test-out`);
  if (!createProfileService(getDb(), { userId: user.id }).getProfile().onboardingComplete) redirect('/onboarding');
  return <TestOutPage milestoneId={params.id} />;
}
