import { errorBodyFor, type ApiErrorBody, type ErrorCode, type ErrorParams } from '../tutoring/errorCodes';
import { PracticeError, toPracticeErrorResponse } from '../services/practiceError';
import { ExamContentError } from '../services/examContentService';

// Level exam errors (S5), shaped like PracticeError. 'unavailable' covers a state that blocks the action
// (locked, running elsewhere, audio or speech down); 'bad_request' a refused input (cooldown, past the deadline).
export type ExamErrorKind = 'not_found' | 'bad_request' | 'unavailable' | 'ai_failed';
const STATUS: Record<ExamErrorKind, number> = { not_found: 404, bad_request: 400, unavailable: 409, ai_failed: 502 };
const CODE: Record<ExamErrorKind, ErrorCode> = { not_found: 'not_found', bad_request: 'bad_request', unavailable: 'part_unavailable', ai_failed: 'ai_failed' };

export class ExamError extends Error {
  readonly code: ErrorCode;
  constructor(message: string, readonly kind: ExamErrorKind, code?: ErrorCode, readonly params?: ErrorParams) {
    super(message);
    this.code = code ?? CODE[kind];
  }
}

// ExamError, plus the practice and exam content errors the sitting service lets through.
export function toExamErrorResponse(err: unknown): { status: number; body: ApiErrorBody } | null {
  if (err instanceof ExamError) return { status: STATUS[err.kind], body: errorBodyFor(err) };
  if (err instanceof PracticeError) return toPracticeErrorResponse(err);
  if (err instanceof ExamContentError) {
    const status = err.kind === 'not_found' ? 404 : err.kind === 'bad_request' ? 400 : 502;
    return { status, body: errorBodyFor(err) };
  }
  return null;
}
