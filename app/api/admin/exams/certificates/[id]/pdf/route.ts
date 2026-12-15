import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { renderCertificatePdf } from '@/lib/certificates/certificatePdf';
import { createCertificateAdmin } from '@/lib/services/certificateService';
import { errorBody } from '@/lib/tutoring/errorCodes';
import { readLogoPng, type CertificateCtx } from '@/app/api/certificates/certificateRoutes';
import { adminGuard } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

// Task 7: the Owner's PDF of any user's certificate (the admin certificate list links here). Students use
// /api/certificates/<id>/pdf, which serves only their own.
export async function GET(_request: Request, props: CertificateCtx): Promise<Response> {
  const admin = await adminGuard('owner');
  if (admin instanceof Response) return admin;
  const { id } = await props.params;
  const certificates = createCertificateAdmin(getDb());
  const cert = certificates.getAny(id);
  if (!cert) return NextResponse.json(errorBody('Certificate not found', 'not_found'), { status: 404 });
  const pdf = await renderCertificatePdf(cert, { logoPng: readLogoPng(), verifyUrl: certificates.verifyUrl(cert.id) });
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="nadoch-sprachnachweis-${cert.level.toLowerCase()}.pdf"`,
      'Cache-Control': 'no-store',
    },
  });
}
