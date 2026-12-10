import { notFound, redirect } from 'next/navigation';
import { requireUserPage } from '@/lib/auth/session';
import { getDb } from '@/lib/db/client';
import { createProfileService } from '@/lib/services/profileService';
import { isTrack, LEVELS } from '@/lib/tutoring/levels';
import type { CefrLevel } from '@/lib/types';
import { LevelExamPage } from '@/components/levelExam/LevelExamPage';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ track: string; level: string }>; searchParams: Promise<{ sitting?: string | string[] }> };

// S19: the exam page of any track and uppercase CEFR level (`/exam/telc/B1`), linked from the tree's exam node
// and the NaDoch! invitation. `?sitting=<id>` opens one sitting (its result) directly.
export default async function ExamPage(props: Props) {
  const { track, level } = await props.params;
  const user = await requireUserPage(`/exam/${encodeURIComponent(track)}/${encodeURIComponent(level)}`);
  if (!isTrack(track) || !(LEVELS as readonly string[]).includes(level)) notFound();
  if (!createProfileService(getDb(), { userId: user.id }).getProfile().onboardingComplete) redirect('/onboarding');
  const { sitting } = await props.searchParams;
  const id = typeof sitting === 'string' && /^\d+$/.test(sitting) ? Number(sitting) : undefined;
  return <LevelExamPage track={track} level={level as CefrLevel} sittingId={id && Number.isSafeInteger(id) && id > 0 ? id : undefined} />;
}
