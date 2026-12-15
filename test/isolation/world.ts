import { getDb } from '@/lib/db/client';
import { createProfileService } from '@/lib/services/profileService';
import { createExamContent } from '@/lib/services/examContentService';
import { createTeilSetContent } from '@/lib/services/teilSetService';
import { createPlacementContent } from '@/lib/services/placementService';
import { sharedSpeechAvailability } from '@/lib/speech/speechAvailability';
import { getSpeechUrl } from '@/lib/speech/speechProvider';
import { addPracticeExercise, seedTutoringCurriculum } from '../tutoringFixtures';
import { smallPlacementExam } from '../placementFixtures';
import { signUpAndSignIn, type SignedInUser } from './realSession';
import { seedAnna, seedBen, type AnnaIds } from './seedAnna';
import { MARKERS } from './markers';

// Task 8: one world for the isolation test. Shared content, then two students: Anna (A) with data in every per-user
// table, made through the real routes and services, and Ben (B), signed in, with only his own provider key.
// Every A value that must never reach B carries a unique marker (./markers).

export type World = { anna: SignedInUser; ben: SignedInUser; ids: AnnaIds; markers: string[] };

export function seedSharedContent(): void {
  const db = getDb();
  seedTutoringCurriculum(db);
  addPracticeExercise(db, 'a1-greet__p1', 'a1-greet', { status: 'approved' });
  // A third a1-greet exercise: Anna's latest answer to it carries a marker (the lesson chat reads it into the prompt).
  db.exec(`INSERT INTO exercises (id, lesson_id, type, content) VALUES ('a1-greet__ex3', 'a1-greet', 'fill_blank', '{"textWithBlank":"Guten ___!","correctAnswer":"Tag"}')`);
  // Generic A1 rank 2: three lessons of two questions, locked for both students (neither finished "Basics"), so its
  // test-out is offered to both (the draw needs 5 questions, 2 per lesson).
  db.exec(`INSERT INTO milestones (id, track, level, title, difficulty_rank) VALUES ('g-a1-m2', 'generic', 'A1', 'Later', 2)`);
  for (const n of [1, 2, 3]) {
    db.prepare("INSERT INTO lessons (id, track, source_level, skill, title) VALUES (?, 'generic', 'A1', 'grammar', ?)").run(`a1-late${n}`, `Later ${n}`);
    db.prepare("INSERT INTO lesson_placements (lesson_id, milestone_id) VALUES (?, 'g-a1-m2')").run(`a1-late${n}`);
    for (const e of [1, 2]) {
      db.prepare("INSERT INTO exercises (id, lesson_id, type, content) VALUES (?, ?, 'multiple_choice', ?)").run(
        `a1-late${n}__ex${e}`,
        `a1-late${n}`,
        JSON.stringify({ question: `Frage ${n}.${e}?`, options: ['ja', 'nein'], correctIndex: 0 }),
      );
    }
  }
  // telc B1: one milestone, so a student who completed its lesson may sit the level exam.
  db.exec(`
    INSERT INTO milestones (id, track, level, title, difficulty_rank) VALUES ('t-b1-m1', 'telc', 'B1', 'B1 basics', 1);
    INSERT INTO lessons (id, track, source_level, skill, title) VALUES ('t-b1-l1', 'telc', 'B1', 'grammar', 'Lesson');
    INSERT INTO lesson_placements (lesson_id, milestone_id) VALUES ('t-b1-l1', 't-b1-m1');
  `);
  createExamContent(db).loadBundled();
  createTeilSetContent(db).loadBundled();
  createPlacementContent(db).replaceExam(smallPlacementExam(), { source: 'bundled' });
  // The speech service counts as up (no network call is made for it): the level exam needs its audio.
  sharedSpeechAvailability().record(getSpeechUrl(db), true);
}

export async function buildWorld(): Promise<World> {
  seedSharedContent();
  const db = getDb();
  const anna = await signUpAndSignIn(db, 'Anna');
  const ben = await signUpAndSignIn(db, 'Ben');
  for (const user of [anna, ben]) {
    createProfileService(db, { userId: user.id }).writeLevelState({ highestUnlockedLevel: 'B1', activeLevel: 'A1' });
  }
  const ids = await seedAnna(anna);
  await seedBen(ben);
  return { anna, ben, ids, markers: [...Object.values(MARKERS), ids.certificateId] };
}
