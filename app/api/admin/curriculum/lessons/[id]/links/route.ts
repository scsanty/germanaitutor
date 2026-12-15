import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createConceptLinkService } from '@/lib/services/conceptLinkService';
import { adminGuard } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const admin = await adminGuard('content_admin');
  if (admin instanceof Response) return admin;
  const { otherLessonId } = await request.json();
  const service = createConceptLinkService(getDb());
  try {
    service.addLink(params.id, otherLessonId);
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
