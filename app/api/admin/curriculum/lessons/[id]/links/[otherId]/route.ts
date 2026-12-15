import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createConceptLinkService } from '@/lib/services/conceptLinkService';
import { adminGuard } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

export async function DELETE(request: Request, props: { params: Promise<{ id: string; otherId: string }> }) {
  const params = await props.params;
  const admin = await adminGuard('content_admin');
  if (admin instanceof Response) return admin;
  const service = createConceptLinkService(getDb());
  service.removeLink(params.id, params.otherId);
  return NextResponse.json({ ok: true });
}
