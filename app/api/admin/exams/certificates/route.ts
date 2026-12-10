import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createCertificateAdmin } from '@/lib/services/certificateService';
import { adminGuard } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

// GET → every user's issued certificate (Owner only), with its holder's email, the Owner's PDF link and the public
// verify link. The signed credential stays out. Task 7: listAll, so the Owner sees every user's certificates; the PDF
// link is the admin route, since the user PDF route serves only the signed-in user's own certificate.
export async function GET() {
  const admin = await adminGuard('owner');
  if (admin instanceof Response) return admin;
  const certificates = createCertificateAdmin(getDb());
  return NextResponse.json(
    certificates.listAll().map((c) => ({
      id: c.id,
      level: c.level,
      holderName: c.holderName,
      email: c.email,
      issuedAt: c.issuedAt,
      writtenPercent: c.writtenPercent,
      oralPercent: c.oralPercent,
      pdfUrl: `/api/admin/exams/certificates/${encodeURIComponent(c.id)}/pdf`,
      verifyUrl: certificates.verifyUrl(c.id),
    }))
  );
}
