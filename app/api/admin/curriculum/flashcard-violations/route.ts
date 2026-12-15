import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createCurriculumAuditService } from '@/lib/services/curriculumAuditService';
import { adminGuard } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

export async function GET() {
  const admin = await adminGuard('content_admin');
  if (admin instanceof Response) return admin;
  return NextResponse.json(createCurriculumAuditService(getDb()).listFlashcardViolations());
}
