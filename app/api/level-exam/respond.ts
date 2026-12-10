import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { toExamErrorResponse } from '@/lib/levelExam/examError';
import { createExamSittingService } from '@/lib/services/examSittingService';
import { errorBody } from '@/lib/tutoring/errorCodes';

export function badRequest(message: string): NextResponse {
  return NextResponse.json(errorBody(message, 'bad_request'), { status: 400 });
}

export async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  const body = await request.json().catch(() => null);
  return typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
}

export const isId = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0;

export type SittingCtx = { params: Promise<{ id: string }> };

// The sitting id from the path: a positive whole number, else null.
export async function sittingIdOf(props: SittingCtx): Promise<number | null> {
  const { id } = await props.params;
  const n = /^\d+$/.test(id) ? Number(id) : NaN;
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

// I6: built for the signed-in user (their AI key; Task 7 scopes the sitting rows by user).
export const sittings = (userId: string) => createExamSittingService(getDb(), { userId });

// Runs a service call and maps ExamError (and the practice and exam content errors) to its status and body.
export async function respond(run: () => unknown | Promise<unknown>): Promise<NextResponse> {
  try {
    return NextResponse.json(await run());
  } catch (err) {
    const mapped = toExamErrorResponse(err);
    if (mapped) return NextResponse.json(mapped.body, { status: mapped.status });
    throw err;
  }
}
