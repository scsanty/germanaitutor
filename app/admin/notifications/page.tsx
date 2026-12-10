import { requireRolePage } from '@/lib/auth/session';
import { NotificationsAdmin } from '@/components/admin/NotificationsAdmin';
import { PAGE_TITLE } from '@/components/admin/adminStyles';

export const dynamic = 'force-dynamic';

export default async function NotificationsAdminPage() {
  await requireRolePage(['owner', 'content_admin'], '/admin/notifications');
  return (
    <div>
      <h1 className={PAGE_TITLE}>Notifications</h1>
      <NotificationsAdmin />
    </div>
  );
}
