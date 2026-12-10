import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createCurriculumStructureService } from '@/lib/services/curriculumStructureService';
import { adminGuard } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

export async function PATCH(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const admin = await adminGuard('content_admin');
  if (admin instanceof Response) return admin;
  const body = await request.json().catch(() => null);
  if (typeof body?.milestoneId !== 'string') return NextResponse.json({ error: 'milestoneId is required' }, { status: 400 });
  try {
    createCurriculumStructureService(getDb()).moveLesson(params.id, body.milestoneId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
