import { requireRolePage } from '@/lib/auth/session';
import { listFormats } from '@/lib/exam/formats';
import { ExamsAdmin } from '@/components/admin/ExamsAdmin';
import { CertificatesAdmin } from '@/components/admin/CertificatesAdmin';
import { BadgeSettingsAdmin } from '@/components/admin/BadgeSettingsAdmin';
import { PAGE_TITLE } from '@/components/admin/adminStyles';

export const dynamic = 'force-dynamic';

// Spec (Admin): /admin/exams — the level exams per track+level (Content admin), the certificates and the badge
// settings (Owner; preflight S8). Each section shows only to the role its routes accept.
export default async function ExamsAdminPage() {
  const admin = await requireRolePage(['owner', 'content_admin'], '/admin/exams');
  const formats = listFormats().map((f) => ({ id: f.id, name: f.name }));
  return (
    <div className="flex flex-col gap-6">
      <h1 className={PAGE_TITLE}>Level exams</h1>
      {admin.roles.includes('content_admin') && <ExamsAdmin formats={formats} />}
      {admin.roles.includes('owner') && (
        <>
          <CertificatesAdmin />
          <BadgeSettingsAdmin />
        </>
      )}
    </div>
  );
}
