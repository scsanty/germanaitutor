import { describe, it, expect } from 'vitest';
import { createDbClient } from './client';
import { runMigrations } from './schema';
import { seedTutoringCurriculum, scheduleReview } from '@/test/tutoringFixtures';
import { testUser } from '@/test/users';

function setup() {
  const db = createDbClient(':memory:');
  seedTutoringCurriculum(db);
  db.exec(`INSERT INTO exercises (id, lesson_id, type, content) VALUES
    ('a1-sein__card', 'a1-sein', 'flashcard', '{"front":"ich bin","back":"I am"}'),
    ('a1-greet__ex3', 'a1-greet', 'flashcard', '{"front":"die Lebensmittel (pl.)","back":"groceries"}')`);
  return db;
}

const deck = (db: ReturnType<typeof setup>) =>
  db
    .prepare(
      `SELECT i.lemma, i.lemma_key, i.source_ref, i.status, s.repetitions, s.ease_factor, s.interval_days, s.next_due_at
       FROM vocabulary_items i JOIN vocabulary_srs_state s ON s.item_id = i.id ORDER BY i.id`
    )
    .all();

describe('migrateFlashcardReviewsToDeck', () => {
  it('moves existing flashcard reviews into the deck with their state and removes them from the exercise reviews', () => {
    const db = setup();
    scheduleReview(db, 'a1-greet__ex2', '2026-10-03');
    scheduleReview(db, 'a1-greet__ex1', '2026-10-03');
    db.prepare("UPDATE exercise_srs_state SET repetitions = 4, ease_factor = 2.2, interval_days = 17 WHERE exercise_id = 'a1-greet__ex2'").run();
    runMigrations(db);
    expect(db.prepare("SELECT 1 FROM exercise_srs_state WHERE exercise_id = 'a1-greet__ex2'").get()).toBeUndefined();
    expect(db.prepare("SELECT 1 FROM exercise_srs_state WHERE exercise_id = 'a1-greet__ex1'").get()).toBeTruthy();
    expect(deck(db)).toEqual([
      {
        lemma: 'der Hund',
        lemma_key: 'der hund',
        source_ref: 'a1-greet__ex2',
        status: 'learning',
        repetitions: 4,
        ease_factor: 2.2,
        interval_days: 17,
        next_due_at: '2026-10-03',
      },
    ]);
    runMigrations(db);
    expect(db.prepare('SELECT COUNT(*) AS n FROM vocabulary_items').get()).toEqual({ n: 1 });
    expect(deck(db)).toHaveLength(1);
  });

  // B1: only vocabulary-lesson flashcards move.
  it('leaves a grammar lesson’s flashcard review where it is', () => {
    const db = setup();
    scheduleReview(db, 'a1-sein__card', '2026-10-03');
    runMigrations(db);
    expect(db.prepare('SELECT exercise_id, next_due_at FROM exercise_srs_state').all()).toEqual([
      { exercise_id: 'a1-sein__card', next_due_at: '2026-10-03' },
    ]);
    expect(db.prepare('SELECT COUNT(*) AS n FROM vocabulary_items').get()).toEqual({ n: 0 });
  });

  // S6 and S8: the key drops the "(pl.)" note, so a not-started starter word is reused, activated, and takes the card's review state.
  it('merges a card into an existing deck item with the same key', () => {
    const db = setup();
    db.exec(`INSERT INTO vocabulary_items (user_id, lemma, lemma_key, meaning_en, level, source, source_ref, status, created_at)
      VALUES ('${testUser(db)}', 'die Lebensmittel', 'die lebensmittel', 'groceries', 'A1', 'starter', 'A1:3', 'not_started', '2026-09-01T10:00:00.000Z')`);
    scheduleReview(db, 'a1-greet__ex3', '2026-10-05');
    runMigrations(db);
    expect(deck(db)).toEqual([
      expect.objectContaining({ lemma: 'die Lebensmittel', source_ref: 'A1:3', status: 'learning', repetitions: 1, next_due_at: '2026-10-05' }),
    ]);
  });

  it('reuses a learning item, keeps its reps and ease, and takes the earlier due date', () => {
    const db = setup();
    const { lastInsertRowid } = db
      .prepare(
        "INSERT INTO vocabulary_items (user_id, lemma, lemma_key, meaning_en, source, source_ref, status, created_at) VALUES (?, 'der Hund', 'der hund', 'dog', 'manual', NULL, 'learning', '2026-09-01T10:00:00.000Z')"
      )
      .run(testUser(db));
    db.prepare(
      "INSERT INTO vocabulary_srs_state (user_id, item_id, repetitions, ease_factor, interval_days, next_due_at, updated_at) VALUES ('test-user', ?, 5, 2.7, 40, '2026-12-01', '2026-09-01T10:00:00.000Z')"
    ).run(lastInsertRowid);
    scheduleReview(db, 'a1-greet__ex2', '2026-10-03');
    runMigrations(db);
    expect(deck(db)).toEqual([
      {
        lemma: 'der Hund',
        lemma_key: 'der hund',
        source_ref: null,
        status: 'learning',
        repetitions: 5,
        ease_factor: 2.7,
        interval_days: 40,
        next_due_at: '2026-10-03',
      },
    ]);
    expect(db.prepare('SELECT COUNT(*) AS n FROM exercise_srs_state').get()).toEqual({ n: 0 });
  });

  it('skips a card whose content is not valid JSON and leaves its review in place', () => {
    const db = setup();
    db.exec("UPDATE exercises SET content = '{' WHERE id = 'a1-greet__ex2'");
    scheduleReview(db, 'a1-greet__ex2', '2026-10-03');
    expect(() => runMigrations(db)).not.toThrow();
    expect(db.prepare('SELECT exercise_id FROM exercise_srs_state').all()).toEqual([{ exercise_id: 'a1-greet__ex2' }]);
    expect(db.prepare('SELECT COUNT(*) AS n FROM vocabulary_items').get()).toEqual({ n: 0 });
  });

  it('changes nothing when the move fails part-way', () => {
    const db = setup();
    scheduleReview(db, 'a1-greet__ex2', '2026-10-03');
    db.exec("CREATE TEMP TRIGGER no_delete BEFORE DELETE ON exercise_srs_state BEGIN SELECT RAISE(ABORT, 'blocked'); END");
    expect(() => runMigrations(db)).toThrow('blocked');
    expect(db.prepare('SELECT COUNT(*) AS n FROM vocabulary_items').get()).toEqual({ n: 0 });
    expect(db.prepare('SELECT COUNT(*) AS n FROM exercise_srs_state').get()).toEqual({ n: 1 });
  });

  // Task 4 M1 (carried to Task 6): each review moves into its own user's deck, also once user_id is NOT NULL.
  it("moves each user's review into that user's own deck", () => {
    const db = setup();
    const anna = testUser(db, { id: 'anna' });
    const ben = testUser(db, { id: 'ben' });
    runMigrations(db); // users exist, so user_id becomes NOT NULL everywhere
    scheduleReview(db, 'a1-greet__ex2', '2026-10-03', anna);
    scheduleReview(db, 'a1-greet__ex2', '2026-10-07', ben);
    expect(() => runMigrations(db)).not.toThrow();
    const owned = db
      .prepare(
        `SELECT i.user_id AS item_user, s.user_id AS state_user, i.lemma, s.next_due_at
         FROM vocabulary_items i JOIN vocabulary_srs_state s ON s.item_id = i.id ORDER BY i.user_id`
      )
      .all();
    expect(owned).toEqual([
      { item_user: anna, state_user: anna, lemma: 'der Hund', next_due_at: '2026-10-03' },
      { item_user: ben, state_user: ben, lemma: 'der Hund', next_due_at: '2026-10-07' },
    ]);
    expect(db.prepare('SELECT COUNT(*) AS n FROM exercise_srs_state').get()).toEqual({ n: 0 });
  });

  it("merges a user's review only into that user's existing item", () => {
    const db = setup();
    const anna = testUser(db, { id: 'anna' });
    const ben = testUser(db, { id: 'ben' });
    db.prepare(
      "INSERT INTO vocabulary_items (user_id, lemma, lemma_key, meaning_en, source, status, created_at) VALUES (?, 'der Hund', 'der hund', 'dog', 'manual', 'not_started', 'now')"
    ).run(anna);
    scheduleReview(db, 'a1-greet__ex2', '2026-10-07', ben);
    runMigrations(db);
    expect(db.prepare('SELECT user_id, status FROM vocabulary_items ORDER BY user_id').all()).toEqual([
      { user_id: anna, status: 'not_started' },
      { user_id: ben, status: 'learning' },
    ]);
  });
});
