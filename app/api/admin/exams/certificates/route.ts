import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createCertificateService } from '@/lib/services/certificateService';
import { adminGuard } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

// GET → every issued certificate with its PDF and public verify links. The signed credential stays out.
export async function GET() {
  const admin = await adminGuard('owner');
  if (admin instanceof Response) return admin;
  const service = createCertificateService(getDb(), { userId: admin.id });
  return NextResponse.json(
    service.list().map((c) => ({
      id: c.id,
      level: c.level,
      holderName: c.holderName,
      issuedAt: c.issuedAt,
      writtenPercent: c.writtenPercent,
      oralPercent: c.oralPercent,
      pdfUrl: `/api/certificates/${encodeURIComponent(c.id)}/pdf`,
      verifyUrl: service.verifyUrl(c.id),
    }))
  );
}
