import { requireRolePage } from '@/lib/auth/session';
import { LessonDetail } from '@/components/admin/CurriculumBrowser';

export const dynamic = 'force-dynamic';

export default async function AdminLessonPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ track?: string }>;
}) {
  const { id } = await params;
  const { track } = await searchParams;
  await requireRolePage('content_admin', `/admin/curriculum/lesson/${encodeURIComponent(id)}`);
  return <LessonDetail lessonId={id} track={track ?? 'generic'} />;
}
