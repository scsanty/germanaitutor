import { requireRolePage } from '@/lib/auth/session';
import { SystemSettingsAdmin } from '@/components/admin/SystemSettingsAdmin';
import { PAGE_TITLE } from '@/components/admin/adminStyles';

export const dynamic = 'force-dynamic';

export default async function SystemSettingsAdminPage() {
  await requireRolePage('owner', '/admin/settings');
  return (
    <div>
      <h1 className={PAGE_TITLE}>Settings</h1>
      <SystemSettingsAdmin />
    </div>
  );
}
