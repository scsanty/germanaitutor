import { requireRolePage } from '@/lib/auth/session';
import { PracticePoolList } from '@/components/admin/PracticePoolList';
import { PAGE_TITLE } from '@/components/admin/adminStyles';

export const dynamic = 'force-dynamic';

export default async function PracticeReviewPage() {
  await requireRolePage('content_admin', '/admin/practice-review');
  return (
    <div>
      <h1 className={PAGE_TITLE}>Practice exercises to review</h1>
      <PracticePoolList status="unreviewed" showFilters />
    </div>
  );
}
