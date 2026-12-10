import { getDb } from '@/lib/db/client';
import { createExamContentService } from '@/lib/services/examContentService';
import { adminError, readJsonObject } from '../../adminResponses';
import { respond } from '../respond';
import { adminGuard } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

// GET → the exam in the file shape, every part's set (the admin's view).
export async function GET(_request: Request, { params }: Ctx) {
  const admin = await adminGuard('content_admin');
  if (admin instanceof Response) return admin;
  const { id } = await params;
  return respond(() => createExamContentService(getDb(), { userId: admin.id }).exportExam(id));
}

// PATCH { status: 'approved' | 'unreviewed' | 'rejected' } → { ok }. B5: only the exam's review changes; a
// rejected exam is never chosen for a sitting.
export async function PATCH(request: Request, { params }: Ctx) {
  const admin = await adminGuard('content_admin');
  if (admin instanceof Response) return admin;
  const { id } = await params;
  const status = (await readJsonObject(request))?.status;
  if (typeof status !== 'string') return adminError('Send { status }', 400);
  return respond(() => createExamContentService(getDb(), { userId: admin.id }).setReview(id, status));
}
