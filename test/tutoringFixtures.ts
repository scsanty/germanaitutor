import type Database from 'better-sqlite3';
import type { GradeResult } from '@/lib/tutoring/grading';
import type { CefrLevel, Track } from '@/lib/types';
import { formatId } from '@/lib/exam/formats';
import { testUser } from './users';

/**
 * Generic A1 has two visible lessons (a1-greet, then a1-sein, which builds on a1-greet).
 * Goethe A1 has one lesson, concept-linked to a1-greet. Generic A2 has one lesson.
 * Exercises are inserted in authored order; their ids are deliberately not in that order
 * alphabetically for a1-sein (…__ex10 before …__ex2).
 */
export function seedTutoringCurriculum(db: Database.Database): void {
  db.exec(`
    INSERT INTO milestones (id, track, level, title, difficulty_rank) VALUES
      ('g-a1-m1', 'generic', 'A1', 'Basics', 1),
      ('o-a1-m1', 'goethe', 'A1', 'Goethe basics', 1),
      ('g-a2-m1', 'generic', 'A2', 'Next steps', 1);
    INSERT INTO lessons (id, track, source_level, skill, title, explanation, examples) VALUES
      ('a1-greet', 'generic', 'A1', 'vocabulary', 'Saying hello', 'Say Hallo to greet someone.', '["Hallo!","Guten Tag!"]'),
      ('a1-sein', 'generic', 'A1', 'grammar', 'The verb sein', 'ich bin, du bist', NULL),
      ('a1-goethe-greet', 'goethe', 'A1', 'vocabulary', 'Goethe greetings', NULL, NULL),
      ('a2-past', 'generic', 'A2', 'grammar', 'The past of sein', NULL, NULL);
    INSERT INTO lesson_placements (lesson_id, milestone_id) VALUES
      ('a1-greet', 'g-a1-m1'),
      ('a1-sein', 'g-a1-m1'),
      ('a1-goethe-greet', 'o-a1-m1'),
      ('a2-past', 'g-a2-m1');
    INSERT INTO exercises (id, lesson_id, type, content) VALUES
      ('a1-greet__ex1', 'a1-greet', 'multiple_choice', '{"question":"How do you greet someone?","options":["Hallo","Tschüss"],"correctIndex":0}'),
      ('a1-greet__ex2', 'a1-greet', 'flashcard', '{"front":"der Hund","back":"the dog"}'),
      ('a1-sein__ex2', 'a1-sein', 'fill_blank', '{"textWithBlank":"Ich ___ müde.","correctAnswer":"bin"}'),
      ('a1-sein__ex10', 'a1-sein', 'free_text', '{"prompt":"Say that you are tired.","modelAnswer":"Ich bin müde."}'),
      ('a1-goethe-greet__ex1', 'a1-goethe-greet', 'multiple_choice', '{"question":"Hi?","options":["Hallo","Nein"],"correctIndex":0}'),
      ('a2-past__ex1', 'a2-past', 'fill_blank', '{"textWithBlank":"Ich ___ müde.","correctAnswer":"war"}');
    INSERT INTO lesson_prerequisites (lesson_id, prerequisite_lesson_id) VALUES ('a1-sein', 'a1-greet');
    INSERT INTO lesson_concept_links (lesson_a_id, lesson_b_id) VALUES ('a1-goethe-greet', 'a1-greet');
  `);
}

export function addAttempt(
  db: Database.Database,
  exerciseId: string,
  result: GradeResult,
  // Task 6: whose answer it is; the service tests' default user unless given.
  options: { source?: 'lesson' | 'queue'; on?: string; userId?: string } = {}
): void {
  const { lesson_id: lessonId } = db.prepare('SELECT lesson_id FROM exercises WHERE id = ?').get(exerciseId) as {
    lesson_id: string;
  };
  const on = options.on ?? '2026-09-24';
  db.prepare(
    `INSERT INTO lesson_attempts (user_id, exercise_id, lesson_id, source, result, answer_text, answered_at, answered_on)
     VALUES (?, ?, ?, ?, ?, 'x', ?, ?)`
  ).run(options.userId ?? testUser(db), exerciseId, lessonId, options.source ?? 'lesson', result, `${on}T10:00:00.000Z`, on);
}

export function markComplete(db: Database.Database, lessonId: string, userId: string = testUser(db)): void {
  db.prepare("INSERT INTO lesson_completions (user_id, lesson_id, completed_at) VALUES (?, ?, '2026-09-24T10:00:00.000Z')").run(
    userId,
    lessonId
  );
}

export function scheduleReview(db: Database.Database, exerciseId: string, nextDueAt: string, userId: string = testUser(db)): void {
  db.prepare(
    `INSERT OR REPLACE INTO exercise_srs_state (user_id, exercise_id, repetitions, ease_factor, interval_days, next_due_at, updated_at)
     VALUES (?, ?, 1, 2.5, 3, ?, '2026-09-24T10:00:00.000Z')`
  ).run(userId, exerciseId, nextDueAt);
}

export function addPracticeExercise(
  db: Database.Database,
  id: string,
  lessonId: string,
  options: { type?: string; content?: unknown; status?: 'unreviewed' | 'approved' | 'rejected'; createdAt?: string } = {}
): void {
  db.prepare(
    `INSERT INTO practice_exercises (id, lesson_id, type, content, review_status, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    lessonId,
    options.type ?? 'multiple_choice',
    JSON.stringify(options.content ?? { question: `Question ${id}?`, options: ['ja', 'nein'], correctIndex: 0 }),
    options.status ?? 'unreviewed',
    options.createdAt ?? '2026-09-29T10:00:00.000Z'
  );
}

/** Generic A1 gains a rank-2 milestone with one lesson (two exercises), locked until "Basics" is complete. */
export function addSecondMilestone(db: Database.Database): void {
  db.exec(`
    INSERT INTO milestones (id, track, level, title, difficulty_rank) VALUES ('g-a1-m2', 'generic', 'A1', 'Later', 2);
    INSERT INTO lessons (id, track, source_level, skill, title) VALUES ('a1-late', 'generic', 'A1', 'grammar', 'A later lesson');
    INSERT INTO lesson_placements (lesson_id, milestone_id) VALUES ('a1-late', 'g-a1-m2');
    INSERT INTO exercises (id, lesson_id, type, content) VALUES
      ('a1-late__ex1', 'a1-late', 'multiple_choice', '{"question":"Q?","options":["ja","nein"],"correctIndex":0}'),
      ('a1-late__ex2', 'a1-late', 'fill_blank', '{"textWithBlank":"Ich ___ hier.","correctAnswer":"bin"}');
  `);
}

// A small listening exercise (audio_questions). `variant` changes the transcript, so each one has its own audio hash.
export function listeningContent(variant = 'Berlin') {
  return {
    transcript: `[Anna f] Ich fahre morgen nach ${variant}.\n[Ben m] Mit dem Zug?\n[Anna f] Nein, mit dem Bus.`,
    questions: [
      { question: `Wie fährt Anna nach ${variant}?`, options: ['Mit dem Zug', 'Mit dem Bus', 'Mit dem Auto'], correctIndex: 1, evidence: 'Nein, mit dem Bus.' },
    ],
  };
}

export function addListeningExercise(db: Database.Database, id: string, lessonId: string, variant = 'Berlin'): string {
  db.prepare("INSERT INTO exercises (id, lesson_id, type, content) VALUES (?, ?, 'audio_questions', ?)").run(id, lessonId, JSON.stringify(listeningContent(variant)));
  return id;
}

// The cache key of a listening exercise made by `listeningContent`.
export async function listeningHash(variant = 'Berlin'): Promise<string> {
  const { audioHash, parseTranscript } = await import('@/lib/audio/transcript');
  const parsed = parseTranscript(listeningContent(variant).transcript);
  if ('error' in parsed) throw new Error(parsed.error);
  return audioHash(parsed);
}

/**
 * Level exams (B1): records a passed sitting per block for the track+level's format, so lessons plus this
 * clear the level. The exam row satisfies the sittings' FK; it is 'rejected' so chooseExam never picks it
 * for a real sitting in tests that also load bundled exams.
 */
export function passLevelExam(
  db: Database.Database,
  track: Track,
  level: CefrLevel,
  blocks: ('written' | 'oral')[] = ['written', 'oral'],
  at = '2026-09-24T10:00:00.000Z',
  // Task 5: whose sittings they are (certificates and the exam history read the user's own); null until Task 7.
  userId: string | null = null
): void {
  const format = formatId(track, level);
  const examId = `${format}__fixture`;
  db.prepare(
    "INSERT OR IGNORE INTO exams (id, format_id, kind, review_status, created_at) VALUES (?, ?, 'reserved', 'rejected', ?)"
  ).run(examId, format, at);
  const sit = db.prepare(
    "INSERT INTO exam_sittings (user_id, exam_id, format_id, block, status, started_at, finished_at, score, max_score) VALUES (?, ?, ?, ?, 'passed', ?, ?, 80, 100)"
  );
  for (const block of blocks) sit.run(userId, examId, format, block, at, at);
}
