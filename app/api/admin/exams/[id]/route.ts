import { getDb } from '@/lib/db/client';
import { createExamContentService } from '@/lib/services/examContentService';
import { adminError, notAdmin, readJsonObject, unauthorized } from '../../adminResponses';
import { respond } from '../respond';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

// GET → the exam in the file shape, every part's set (the admin's view).
export async function GET(_request: Request, { params }: Ctx) {
  if (await notAdmin()) return unauthorized();
  const { id } = await params;
  return respond(() => createExamContentService(getDb()).exportExam(id));
}

// PATCH { status: 'approved' | 'unreviewed' | 'rejected' } → { ok }. B5: only the exam's review changes; a
// rejected exam is never chosen for a sitting.
export async function PATCH(request: Request, { params }: Ctx) {
  if (await notAdmin()) return unauthorized();
  const { id } = await params;
  const status = (await readJsonObject(request))?.status;
  if (typeof status !== 'string') return adminError('Send { status }', 400);
  return respond(() => createExamContentService(getDb()).setReview(id, status));
}
