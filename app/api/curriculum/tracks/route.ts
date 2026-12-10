import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createCurriculumService } from '@/lib/services/curriculumService';
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const service = createCurriculumService(getDb());
  return NextResponse.json(service.listTracks());
}
