import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createLessonAdminService } from '@/lib/services/lessonAdminService';
import { createLessonDeleteService } from '@/lib/services/lessonDeleteService';
import { adminGuard } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const admin = await adminGuard('content_admin');
  if (admin instanceof Response) return admin;
  const input = await request.json();
  const service = createLessonAdminService(getDb());
  try {
    const lesson = service.createLesson(input);
    return NextResponse.json(lesson, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const admin = await adminGuard('content_admin');
  if (admin instanceof Response) return admin;
  const { lessonIds } = await request.json();
  const service = createLessonDeleteService(getDb());
  try {
    service.batchDelete(lessonIds);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
