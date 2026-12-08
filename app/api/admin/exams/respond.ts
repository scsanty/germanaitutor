import { NextResponse } from 'next/server';
import { ExamContentError, type ExamContentErrorKind } from '@/lib/services/examContentService';
import { adminError } from '../adminResponses';

const STATUS: Record<ExamContentErrorKind, number> = { not_found: 404, bad_request: 400, generation_failed: 502 };

// Admin errors are English { error } (I5). An ExamContentError becomes its status; anything else is a 500.
export async function respond(run: () => unknown): Promise<NextResponse> {
  try {
    return NextResponse.json((await run()) ?? { ok: true });
  } catch (err) {
    if (err instanceof ExamContentError) return adminError(err.message, STATUS[err.kind]);
    throw err;
  }
}
