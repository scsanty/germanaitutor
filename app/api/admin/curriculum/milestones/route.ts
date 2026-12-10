import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createCurriculumStructureService } from '@/lib/services/curriculumStructureService';
import { adminGuard } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const admin = await adminGuard('content_admin');
  if (admin instanceof Response) return admin;
  const { track, level, title, titleDe, description, descriptionDe, difficultyRank } = await request.json();
  const service = createCurriculumStructureService(getDb());
  try {
    const milestone = service.createMilestone(track, level, { title, titleDe, description, descriptionDe }, difficultyRank);
    return NextResponse.json(milestone, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
