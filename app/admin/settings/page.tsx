import { requireRolePage } from '@/lib/auth/session';
import { SystemSettingsAdmin } from '@/components/admin/SystemSettingsAdmin';
import { Card, CardHeader } from '@/components/ui/card';
import { HINT, PAGE_TITLE } from '@/components/admin/adminStyles';

export const dynamic = 'force-dynamic';

export default async function SystemSettingsAdminPage() {
  await requireRolePage('owner', '/admin/settings');
  return (
    <div>
      <h1 className={PAGE_TITLE}>Settings</h1>
      <Card className="mb-6 min-w-0 gap-2">
        <CardHeader>
          <h2 className="text-lg leading-tight">Before going public</h2>
          <p className={HINT}>
            Work through <code>docs/launch-checklist.md</code> in the repository first: email delivery, Google sign-in,
            the Impressum and privacy text, backups and the other launch-time checks.
          </p>
        </CardHeader>
      </Card>
      <SystemSettingsAdmin />
    </div>
  );
}
