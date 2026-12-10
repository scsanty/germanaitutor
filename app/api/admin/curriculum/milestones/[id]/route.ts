import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createCurriculumStructureService } from '@/lib/services/curriculumStructureService';
import { adminGuard } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const admin = await adminGuard('content_admin');
  if (admin instanceof Response) return admin;
  try {
    return NextResponse.json(createCurriculumStructureService(getDb()).previewMilestoneDelete(params.id));
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}

export async function PATCH(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const admin = await adminGuard('content_admin');
  if (admin instanceof Response) return admin;
  const { title, titleDe, description, descriptionDe, difficultyRank } = await request.json();
  const service = createCurriculumStructureService(getDb());
  try {
    const milestone = service.updateMilestone(params.id, { title, titleDe, description, descriptionDe, difficultyRank });
    return NextResponse.json(milestone);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}

export async function DELETE(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const admin = await adminGuard('content_admin');
  if (admin instanceof Response) return admin;
  const service = createCurriculumStructureService(getDb());
  try {
    service.deleteMilestone(params.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
