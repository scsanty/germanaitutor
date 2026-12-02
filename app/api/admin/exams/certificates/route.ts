import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createCertificateService } from '@/lib/services/certificateService';
import { notAdmin, unauthorized } from '../../adminResponses';

export const dynamic = 'force-dynamic';

// GET → every issued certificate with its PDF and public verify links. The signed credential stays out.
export async function GET() {
  if (await notAdmin()) return unauthorized();
  const service = createCertificateService(getDb());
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
