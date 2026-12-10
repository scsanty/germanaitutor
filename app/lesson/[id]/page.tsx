import { redirect } from 'next/navigation';
import { requireUserPage } from '@/lib/auth/session';
import { getDb } from '@/lib/db/client';
import { createProfileService } from '@/lib/services/profileService';
import { LessonPage } from '@/components/tutoring/LessonPage';

export const dynamic = 'force-dynamic';

export default async function Lesson(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const user = await requireUserPage(`/lesson/${encodeURIComponent(params.id)}`);
  if (!createProfileService(getDb(), { userId: user.id }).getProfile().onboardingComplete) {
    redirect('/onboarding');
  }
  return <LessonPage lessonId={params.id} />;
}
