import { NextResponse } from 'next/server';
import { renderCertificatePdf } from '@/lib/certificates/certificatePdf';
import { errorBody } from '@/lib/tutoring/errorCodes';
import { certificates, readLogoPng, type CertificateCtx } from '../../certificateRoutes';
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

// The certificate PDF, rendered per request from the stored row (S14).
export async function GET(_request: Request, props: CertificateCtx): Promise<Response> {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const { id } = await props.params;
  const service = certificates(user.id);
  const cert = service.get(id);
  if (!cert) return NextResponse.json(errorBody('Certificate not found', 'not_found'), { status: 404 });
  const pdf = await renderCertificatePdf(cert, { logoPng: readLogoPng(), verifyUrl: service.verifyUrl(cert.id) });
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="nadoch-sprachnachweis-${cert.level.toLowerCase()}.pdf"`,
      'Cache-Control': 'no-store',
    },
  });
}
