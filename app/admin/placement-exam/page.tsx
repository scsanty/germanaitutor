import { requireRolePage } from '@/lib/auth/session';
import { getDb } from '@/lib/db/client';
import { createPlacementService } from '@/lib/services/placementService';
import { PlacementExamAdmin } from '@/components/admin/PlacementExamAdmin';

export const dynamic = 'force-dynamic';

export default async function PlacementExamAdminPage() {
  const admin = await requireRolePage('content_admin', '/admin/placement-exam');
  return <PlacementExamAdmin questionCount={createPlacementService(getDb(), { userId: admin.id }).questionCount()} />;
}
