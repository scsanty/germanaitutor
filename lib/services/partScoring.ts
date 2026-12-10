// Part scoring shared by exam practice (examPracticeService) and the level exam sittings (examSittingService).
// B2: nothing here checks an attempt's age or its HTTP-facing state; each caller applies its own rules first.
import type Database from 'better-sqlite3';
import type { ExamFormat, ExamPart } from '../exam/formats';
import type { ItemReview } from '../exam/practiceViews';
import type { TeilSetContent } from '../exam/teilSets';
import type { SpokenGrade } from '../speaking/spokenGrading';
import type { LocalizedText } from '../i18n/localizedText';
import type { LetterAnswer, LetterContent } from '../tasks/letter';
import { answerTexts } from '../tasks/answerTexts';
import { correctTexts, gradeTask, parseTaskAnswer, type TaskAnswer } from '../tasks/taskTypes';
import type { MatchingContent } from '../tasks/matching';
import type { LetterGrade } from '../writing/letterGrading';
import { pointsFor, rubricMaxPoints, type Grade, type WritingRubric } from '../writing/rubric';
import type { AiRequest, AiResult } from './aiService';
import { gradeLetter } from './letterGradingService';
import { PracticeError } from './practiceError';
import { round2 } from './teilAttempts';

// A submitted answer (or a saved draft) for a set, or null when it doesn't fit. I9: "none" (null) is only an
// answer when the matching part offers it; an unanswered matching item is -1 (S8).
export function parsePartAnswer(set: TeilSetContent, raw: unknown): TaskAnswer | null {
  const answer = parseTaskAnswer(set.taskType, raw, set.content);
  const noneWithoutOption = answer?.type === 'matching' && !(set.content as MatchingContent).allowNone && answer.selected.some((s) => s === null);
  return answer && !noneWithoutOption ? answer : null;
}

// A letter or spoken part has no per-item review (gradeTask throws for them): its grade is stored instead (B4).
export function reviewOf(set: TeilSetContent, answer: TaskAnswer): { review: ItemReview[]; right: number } {
  if (set.taskType === 'letter' || set.taskType === 'spoken') return { review: [], right: 0 };
  // Final review I1: an exam form gap ignores case, trailing punctuation, spacing and umlaut spellings.
  const { itemResults } = gradeTask(set.taskType, set.content, answer, { looseTyped: true });
  const correct = correctTexts(set.taskType, set.content);
  const given = answerTexts(set.taskType, set.content, answer);
  const review = itemResults.map((right, index) => ({ index, answerText: given[index], right, correct: correct[index], explanation: set.explanations[index] }));
  return { review, right: itemResults.filter(Boolean).length };
}

// An objective part (reading, cloze, matching, listening): the right items' share of the part's points.
export function scoreObjective(set: TeilSetContent, part: ExamPart, answer: TaskAnswer): { score: number; maxScore: number; review: ItemReview[] } {
  const { review, right } = reviewOf(set, answer);
  return { score: review.length > 0 ? round2((right * part.points) / review.length) : 0, maxScore: part.points, review };
}

// Every criterion at its lowest grade: what an empty letter or a silent spoken part is worth, with no AI call.
function lowestGrades(rubric: WritingRubric, nothing: LocalizedText) {
  const criteria = rubric.criteria.map((c) => {
    const graded = Object.entries(c.points).filter(([, p]) => p !== undefined) as [Grade, number][];
    const lowest = graded.reduce((low, g) => (g[1] < low[1] ? g : low))[0];
    return { id: c.id, grade: lowest, justification: nothing };
  });
  const maxPoints = rubricMaxPoints(rubric);
  const points = pointsFor(rubric, Object.fromEntries(criteria.map((c) => [c.id, c.grade])));
  const percent = maxPoints ? Math.round((points / maxPoints) * 100) : 0;
  return { criteria, points, maxPoints, percent };
}

// Nothing was written: every criterion at its lowest grade, and no AI call.
export function emptyLetterGrade(rubric: WritingRubric, summary?: LocalizedText): LetterGrade {
  const nothing = summary ?? { en: 'Nothing was written.', de: 'Es wurde nichts geschrieben.' };
  return { marks: [], ...lowestGrades(rubric, nothing), corrected: '', summary: nothing };
}

// B2: nothing was said (an exam part closed at its deadline untouched): the spoken counterpart of emptyLetterGrade.
export function emptySpokenGrade(rubric: WritingRubric, summary?: LocalizedText): SpokenGrade {
  const nothing = summary ?? { en: 'Nothing was said.', de: 'Es wurde nichts gesagt.' };
  return { marks: [], ...lowestGrades(rubric, nothing), pronunciation: null, summary: nothing, estimate: null };
}

export interface LetterPartDeps {
  // Task 5: whose AI key grades the letter (BYOK).
  userId: string;
  generate?: (request: AiRequest) => Promise<AiResult>;
  now?: () => Date;
}

// B2: a letter part's grade: the AI on the part's rubric with the German-only task (its marks go to the error log
// as 'teil'), or emptyLetterGrade for an empty text. Throws PracticeError ('ai_failed' when the AI fails).
export async function gradeLetterPart(
  db: Database.Database,
  input: { format: ExamFormat; part: ExamPart; set: TeilSetContent; answer: LetterAnswer },
  deps: LetterPartDeps
): Promise<LetterGrade> {
  const { format, part, set, answer } = input;
  const rubric = part.rubric;
  if (!rubric) throw new PracticeError(`${part.id} has no rubric yet`, 'unavailable');
  const task = (set.content as LetterContent).tasks[answer.taskIndex];
  if (!task) throw new PracticeError('That task does not exist', 'bad_request');
  if (!answer.text.trim()) return emptyLetterGrade(rubric);
  const outcome = await gradeLetter(
    db,
    { level: format.level, formatId: format.id, partId: part.id, formatName: format.name, rubric, task, text: answer.text, source: 'teil', germanOnlyTask: true },
    { userId: deps.userId, generate: deps.generate, now: deps.now }
  );
  if (!outcome.ok) throw new PracticeError(outcome.error, outcome.code === 'bad_request' ? 'bad_request' : 'ai_failed', outcome.code, outcome.params);
  return outcome.grade;
}
