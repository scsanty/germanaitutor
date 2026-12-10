import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createProgressService } from '@/lib/services/progressService';
import { errorBody } from '@/lib/tutoring/errorCodes';
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, props: { params: Promise<{ id: string }> }) {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const params = await props.params;
  const view = await createProgressService(getDb(), { userId: user.id }).getLessonView(params.id);
  if (!view) return NextResponse.json(errorBody('Lesson not found', 'not_found'), { status: 404 });
  return NextResponse.json(view);
}
