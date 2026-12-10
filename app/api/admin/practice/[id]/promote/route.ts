import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createPracticeAdminService, PracticeAdminError } from '@/lib/services/practiceAdminService';
import { adminGuard } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

export async function POST(_request: Request, props: { params: Promise<{ id: string }> }) {
  const admin = await adminGuard('content_admin');
  if (admin instanceof Response) return admin;
  const { id } = await props.params;
  try {
    return NextResponse.json(createPracticeAdminService(getDb()).promote(id));
  } catch (err) {
    if (err instanceof PracticeAdminError) {
      return NextResponse.json({ error: err.message }, { status: err.kind === 'not_found' ? 404 : 400 });
    }
    throw err;
  }
}
