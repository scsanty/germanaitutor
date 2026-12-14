import { getDb } from '@/lib/db/client';
import { createErrorLogService } from '@/lib/services/errorLogService';
import { createMemoryStore } from '@/lib/services/memoryStore';
import { createSpeechClipService } from '@/lib/services/speechClipService';
import { recordClearance } from '@/lib/levelExam/clearance';
import { passLevelExam } from '../tutoringFixtures';
import { callRoute, type Method, type RouteCall } from './callRoute';
import { queueAiReply } from './fakeAi';
import { MARKERS } from './markers';
import { actAs, type SignedInUser } from './realSession';

export type AnnaIds = {
  userId: string;
  providerId: number;
  deckItemId: number;
  finishedAttemptId: number;
  openAttemptId: number;
  spokenAttemptId: number;
  mockId: string;
  sittingId: number;
  sittingAttemptId: number;
  certificateId: string;
  testOutAttemptId: number;
  testOutNextExerciseId: string;
  lessonClipId: string;
  teilClipId: string;
};

// Calls a route as the signed-in user and insists on success: each of Anna's ids is real (the positive control).
export async function ok(file: string, method: Method, call: RouteCall = {}): Promise<any> {
  const res = await callRoute(`app/api/${file}/route.ts`, method, call);
  if (res.status >= 300) throw new Error(`${method} ${file} answered ${res.status}: ${res.text.slice(0, 300)}`);
  return res.json;
}

const NORMALIZED = JSON.stringify({ lemma: 'aquarellieren', partOfSpeech: 'verb', plural: null, meaningEn: MARKERS.deckMeaning, meaningDe: 'mit Wasserfarben malen' });
const lessonAnswer = (exerciseId: string, answer: unknown) => ok('tutoring/attempts', 'POST', { body: { exerciseId, answer, source: 'lesson' } });

export async function seedAnna(anna: SignedInUser): Promise<AnnaIds> {
  const db = getDb();
  actAs(anna);
  await ok('profile', 'PATCH', { body: { displayName: MARKERS.displayName, uiLanguage: 'de', theme: 'light', soundEnabled: false } });
  const provider = await ok('providers', 'POST', {
    body: { providerType: 'anthropic', label: MARKERS.providerLabel, apiKey: MARKERS.apiKey, selectedModel: 'model-1' },
  });
  await ok('providers/active', 'PUT', { body: { id: provider.id } });

  // Tutoring: a completed lesson, a wrong answer in the next one, a chat, a practice batch and its answer.
  await lessonAnswer('a1-greet__ex1', { type: 'multiple_choice', selectedIndex: 0 });
  await lessonAnswer('a1-greet__ex2', { type: 'flashcard', rating: 'knew' });
  await lessonAnswer('a1-greet__ex3', { type: 'fill_blank', text: 'Tag' });
  await ok('tutoring/lessons/[id]/complete', 'POST', { params: { id: 'a1-greet' } });
  await lessonAnswer('a1-greet__ex3', { type: 'fill_blank', text: MARKERS.lessonAnswer });
  await lessonAnswer('a1-sein__ex2', { type: 'fill_blank', text: MARKERS.wrong });
  queueAiReply(MARKERS.aiReply);
  await ok('tutoring/lessons/[id]/chat', 'POST', { params: { id: 'a1-greet' }, body: { message: MARKERS.chat } });
  await ok('tutoring/lessons/[id]/practice', 'POST', { params: { id: 'a1-greet' } });
  await ok('tutoring/practice/answer', 'POST', { body: { practiceExerciseId: 'a1-greet__p1', answer: { type: 'multiple_choice', selectedIndex: 0 } } });
  // A failed test-out of the first milestone, still cooling down (the tiny curriculum is below the draw minimum, so the
  // row is written as the service would leave it).
  const answers = [{ exerciseId: 'a1-greet__ex1', answerText: MARKERS.testOut, result: 'wrong', correctAnswer: 'Hallo' }];
  db.prepare(
    "INSERT INTO milestone_testouts (user_id, milestone_id, status, exercise_ids, answers, score, max_score, started_at, finished_at) VALUES (?, 'g-a1-m1', 'failed', ?, ?, 0, 1, ?, ?)",
  ).run(anna.id, JSON.stringify(['a1-greet__ex1']), JSON.stringify(answers), new Date().toISOString(), new Date().toISOString());
  // I1: a test-out in progress on g-a1-m2 (one question answered), then a failed one cooling down on the same
  // milestone. Ben is offered the same test-out: he must see neither.
  const run = await ok('tutoring/milestones/[id]/testout', 'POST', { params: { id: 'g-a1-m2' } });
  await ok('tutoring/milestones/[id]/testout/answer', 'POST', { params: { id: 'g-a1-m2' }, body: { exerciseId: run.questions[0].id, answer: { type: 'multiple_choice', selectedIndex: 0 } } });
  const at = new Date().toISOString();
  db.prepare(
    "INSERT INTO milestone_testouts (user_id, milestone_id, status, exercise_ids, answers, score, max_score, started_at, finished_at) VALUES (?, 'g-a1-m2', 'failed', ?, '[]', 0, 5, ?, ?)",
  ).run(anna.id, JSON.stringify(run.questions.map((q: { id: string }) => q.id)), at, at);
  createErrorLogService(db, { userId: anna.id }).record('freestyle_chat', [{ category: 'word_order', wrong: MARKERS.wrong, right: 'richtig' }]);
  createMemoryStore(db, { userId: anna.id }).setEntity('note', 'anna', { text: MARKERS.memory });

  // Vocabulary deck and Freestyle.
  queueAiReply(NORMALIZED);
  const word = await ok('flashcards/words', 'POST', { body: { word: 'aquarellieren' } });
  await ok('flashcards/answer', 'POST', { body: { itemId: word.itemId, rating: 'knew' } });
  await ok('freestyle/[mode]/session', 'POST', { params: { mode: 'conversation' }, body: { level: 'A1', setup: {} } });
  await ok('freestyle/[mode]/message', 'POST', { params: { mode: 'conversation' }, body: { text: MARKERS.freestyle } });

  // Exam practice: a finished attempt (in a mock), an open one, and an open spoken one.
  const matching = { type: 'matching', selected: [-1, -1, -1, -1, -1] };
  const finished = await ok('exam-practice/start', 'POST', { body: { formatId: 'telc-b1', partId: 'lesen-1' } });
  await ok('exam-practice/submit', 'POST', { body: { attemptId: finished.attemptId, answers: matching } });
  const mockId = 'mock-anna-7f3e';
  db.prepare('UPDATE teil_attempts SET mock_id = ? WHERE id = ?').run(mockId, finished.attemptId);
  const open = await ok('exam-practice/start', 'POST', { body: { formatId: 'telc-b1', partId: 'lesen-1' } });
  const set = db.prepare("SELECT id FROM teil_sets WHERE format_id = 'telc-b1' AND part_id = 'sprechen-3' ORDER BY id LIMIT 1").get() as { id: string };
  const spokenAttemptId = Number(
    db
      .prepare("INSERT INTO teil_attempts (user_id, format_id, part_id, set_id, kind, max_score, started_at, answers) VALUES (?, 'telc-b1', 'sprechen-3', ?, 'practice', 15, ?, ?)")
      .run(anna.id, set.id, new Date().toISOString(), JSON.stringify({ type: 'spoken', clipIds: [] })).lastInsertRowid,
  );

  // Level exam: an open telc B1 written sitting with an open part; a passed NaDoch B1 and its certificate.
  db.prepare("INSERT INTO lesson_completions (user_id, lesson_id, completed_at) VALUES (?, 't-b1-l1', '2026-09-01T00:00:00.000Z')").run(anna.id);
  const sitting = await ok('level-exam/[track]/[level]', 'POST', { params: { track: 'telc', level: 'B1' }, body: { block: 'written' } });
  // Only an oral sitting takes notes through the route; the marker sits on the row so any leak of it shows.
  db.prepare('UPDATE exam_sittings SET notes = ? WHERE id = ?').run(MARKERS.notes, sitting.id);
  const part = await ok('level-exam/sittings/[id]/part', 'POST', { params: { id: String(sitting.id) }, body: { partId: 'lesen-1' } });
  passLevelExam(db, anna.id, 'generic', 'B1');
  recordClearance(db, anna.id, 'generic', 'A1', new Date('2026-09-02T00:00:00.000Z'));
  const certificate = await ok('certificates', 'POST', { body: { level: 'B1' } });

  // Speech clips: one for a lesson, one for her open spoken attempt.
  const clips = createSpeechClipService(db, { userId: anna.id });
  const ogg = Buffer.concat([Buffer.from('OggS'), Buffer.from(MARKERS.clip)]);
  const lessonClipId = clips.savePartnerClip('lesson:a1-greet', ogg, MARKERS.clip);
  const teilClipId = clips.savePartnerClip(`teil:${spokenAttemptId}`, ogg, MARKERS.clip);

  // Placement: a best result, and a test running again.
  const first = await ok('placement/start', 'POST');
  await ok('placement/answer', 'POST', { body: { questionId: first.question.id, answer: { type: 'multiple_choice', selectedIndex: 0 } } });
  await ok('placement/stop', 'POST');
  await ok('placement/start', 'POST');

  return {
    userId: anna.id,
    providerId: provider.id,
    deckItemId: word.itemId,
    finishedAttemptId: finished.attemptId,
    openAttemptId: open.attemptId,
    spokenAttemptId,
    mockId,
    sittingId: sitting.id,
    sittingAttemptId: part.attemptId,
    certificateId: certificate.id,
    testOutAttemptId: run.attemptId,
    testOutNextExerciseId: run.questions[1].id,
    lessonClipId,
    teilClipId,
  };
}

// Ben has his own working key (so AI paths run for him too) and nothing else.
export async function seedBen(ben: SignedInUser): Promise<void> {
  actAs(ben);
  const provider = await ok('providers', 'POST', { body: { providerType: 'anthropic', label: 'B-key', apiKey: 'sk-B-key', selectedModel: 'model-1' } });
  await ok('providers/active', 'PUT', { body: { id: provider.id } });
}
