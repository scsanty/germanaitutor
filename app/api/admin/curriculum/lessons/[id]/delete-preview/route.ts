import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createLessonDeleteService } from '@/lib/services/lessonDeleteService';
import { adminGuard } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const admin = await adminGuard('content_admin');
  if (admin instanceof Response) return admin;
  const service = createLessonDeleteService(getDb());
  try {
    const preview = service.getDeletePreview(params.id);
    return NextResponse.json(preview);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 404 });
  }
}
