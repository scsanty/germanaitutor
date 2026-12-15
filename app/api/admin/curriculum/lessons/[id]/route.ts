import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createLessonAdminService } from '@/lib/services/lessonAdminService';
import { adminGuard } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

export async function PATCH(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const admin = await adminGuard('content_admin');
  if (admin instanceof Response) return admin;
  const input = await request.json();
  const service = createLessonAdminService(getDb());
  try {
    const lesson = service.updateLesson(params.id, input);
    return NextResponse.json(lesson);
  } catch (err) {
    const message = (err as Error).message;
    const status = message.toLowerCase().includes('not found') ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
