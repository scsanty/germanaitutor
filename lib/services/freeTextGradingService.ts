import type Database from 'better-sqlite3';
import type { LocalizedText } from '../i18n/localizedText';
import type { GradeResult } from '../tutoring/grading';
import { buildFreeTextGradingPrompt, parseFreeTextGrade, type FreeTextGradingInput, type FreeTextMistake } from '../tutoring/freeTextGrading';
import type { ErrorCode, ErrorParams } from '../tutoring/errorCodes';
import { generateWithActiveProvider } from './aiService';

export type FreeTextGradeOutcome =
  // S7: mistakes are returned, never logged here (placement shares this grader and never logs).
  | { ok: true; result: GradeResult; feedback: LocalizedText | null; mistakes?: FreeTextMistake[]; pronunciation?: LocalizedText }
  | { ok: false; error: string; code?: ErrorCode; params?: ErrorParams };

// Graded with `userId`'s own AI key (BYOK).
export async function gradeFreeText(
  db: Database.Database,
  userId: string,
  input: FreeTextGradingInput,
  keyFilePath?: string
): Promise<FreeTextGradeOutcome> {
  const response = await generateWithActiveProvider(db, buildFreeTextGradingPrompt(input), userId, keyFilePath);
  if (!response.ok) return response;
  const parsed = parseFreeTextGrade(response.text, { pronunciation: input.unclearWords !== undefined });
  if (!parsed) return { ok: false, error: 'The AI replied in an unexpected format', code: 'ai_bad_reply' };
  return { ok: true, ...parsed };
}
