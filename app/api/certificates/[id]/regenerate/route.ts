import { NextResponse } from 'next/server';
import { respond } from '../../../level-exam/respond';
import { certificates, type CertificateCtx } from '../../certificateRoutes';
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

// S14: re-issues the certificate with the current display name, keeping its verification id.
export async function POST(_request: Request, props: CertificateCtx): Promise<NextResponse> {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const { id } = await props.params;
  return respond(async () => {
    const cert = await certificates(user.id).regenerate(id);
    return { id: cert.id, level: cert.level, holderName: cert.holderName, issuedAt: cert.issuedAt };
  });
}
