import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createPracticeAdminService, type PracticeReviewStatus } from '@/lib/services/practiceAdminService';
import { isCefrLevel, isTrack } from '@/lib/tutoring/levels';
import { adminGuard } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

const STATUSES: readonly string[] = ['unreviewed', 'approved', 'rejected'];

export async function GET(request: Request) {
  const admin = await adminGuard('content_admin');
  if (admin instanceof Response) return admin;
  const query = new URL(request.url).searchParams;
  const status = query.get('status');
  const track = query.get('track');
  const level = query.get('level');
  const lessonId = query.get('lessonId');
  return NextResponse.json(
    createPracticeAdminService(getDb()).list({
      status: status && STATUSES.includes(status) ? (status as PracticeReviewStatus) : undefined,
      track: isTrack(track) ? track : undefined,
      level: isCefrLevel(level) ? level : undefined,
      lessonId: lessonId ?? undefined,
    })
  );
}
