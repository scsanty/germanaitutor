import { redirect } from 'next/navigation';
import { isAdminSessionValid } from '@/lib/auth/adminSession';
import { listFormats } from '@/lib/exam/formats';
import { ExamsAdmin } from '@/components/admin/ExamsAdmin';
import { CertificatesAdmin } from '@/components/admin/CertificatesAdmin';
import { BadgeSettingsAdmin } from '@/components/admin/BadgeSettingsAdmin';
import { PAGE_TITLE } from '@/components/admin/adminStyles';

export const dynamic = 'force-dynamic';

// Spec (Admin): /admin/exams — the level exams per track+level, the certificates and the badge settings.
export default async function ExamsAdminPage() {
  if (!(await isAdminSessionValid())) redirect('/admin/login');
  const formats = listFormats().map((f) => ({ id: f.id, name: f.name }));
  return (
    <div className="flex flex-col gap-6">
      <h1 className={PAGE_TITLE}>Level exams</h1>
      <ExamsAdmin formats={formats} />
      <CertificatesAdmin />
      <BadgeSettingsAdmin />
    </div>
  );
}
