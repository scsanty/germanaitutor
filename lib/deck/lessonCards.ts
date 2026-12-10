import type Database from 'better-sqlite3';
import type { SrsState } from '../tutoring/srs';
import { lemmaKey } from './lemmaKey';

// This module uses only `db` and pure helpers, so `lib/db/schema.ts` can import it for the
// flashcard migration without pulling in the service graph (S8).

const NOUN_WITH_PLURAL = /^((?:der|die|das)(?:\/(?:der|die|das))?\s+[^,]+?),\s*(die\s+\S.*)$/;
const TRAILING_NOTE = /\s*\([^()]*\)\s*$/;

// S6: flashcard fronts aren't lemmas. "das Zeugnis, die Zeugnisse" is the lemma "das Zeugnis" with
// the plural "die Zeugnisse"; any other front is used verbatim.
export function lessonCardLemma(front: string): { lemma: string; plural: string | null } {
  const text = front.trim().replace(/\s+/g, ' ');
  const match = NOUN_WITH_PLURAL.exec(text);
  if (match) return { lemma: match[1], plural: match[2] };
  return { lemma: text, plural: null };
}

// S6: a trailing note such as "(pl.)" or "(steigt um, ist umgestiegen)" is dropped from the key
// only, so "die Lebensmittel (pl.)" dedupes against a starter "die Lebensmittel". The displayed
// lemma keeps it.
export function lessonCardKey(lemma: string): string {
  const stripped = lemma.replace(TRAILING_NOTE, '');
  return lemmaKey(stripped || lemma);
}

// Task 6 (B2): whose deck. A signed-in user's id; null only for the startup migration of rows from before Accounts,
// which have no user yet (the NOT NULL step then gives them to the Owner). `user_id IS ?` matches either.
// Task 7: the exported request-path functions take a `string`, so tsc refuses a caller with no user; only
// `upsertLegacyLessonCard` (the startup migration) accepts null.
type DeckOwner = string | null;

export interface DeckItemRef {
  id: number;
  lemma: string;
  status: 'not_started' | 'learning';
}

export function findItemByKey(db: Database.Database, userId: string, key: string): DeckItemRef | undefined {
  return findItem(db, userId, key);
}

function findItem(db: Database.Database, userId: DeckOwner, key: string): DeckItemRef | undefined {
  return db.prepare('SELECT id, lemma, status FROM vocabulary_items WHERE user_id IS ? AND lemma_key = ?').get(userId, key) as
    | DeckItemRef
    | undefined;
}

// The one place a deck review state is created. INSERT OR IGNORE: an item keeps the state it has. The state takes
// its user from the item, and nothing is written for another user's item.
export function insertDeckSrs(db: Database.Database, userId: string, itemId: number, state: SrsState, at: string): void {
  insertSrs(db, userId, itemId, state, at);
}

function insertSrs(db: Database.Database, userId: DeckOwner, itemId: number, state: SrsState, at: string): void {
  db.prepare(
    `INSERT OR IGNORE INTO vocabulary_srs_state (user_id, item_id, repetitions, ease_factor, interval_days, next_due_at, updated_at)
     SELECT user_id, id, ?, ?, ?, ?, ? FROM vocabulary_items WHERE id = ? AND user_id IS ?`
  ).run(state.repetitions, state.easeFactor, state.intervalDays, state.nextDueAt, at, itemId, userId);
}

// Puts an existing item of the user into learning; a state it already has is kept.
export function activateItem(db: Database.Database, userId: string, itemId: number, state: SrsState, at: string): void {
  activate(db, userId, itemId, state, at);
}

function activate(db: Database.Database, userId: DeckOwner, itemId: number, state: SrsState, at: string): void {
  db.prepare("UPDATE vocabulary_items SET status = 'learning' WHERE id = ? AND user_id IS ?").run(itemId, userId);
  insertSrs(db, userId, itemId, state, at);
}

export interface LessonCardInput {
  lemma: string;
  plural: string | null;
  meaningEn: string;
  exerciseId: string;
  state: SrsState;
  at: string;
}

// Task 4: a vocabulary-lesson flashcard enters the deck with its review state. An existing item with
// the same key is kept and activated; when it already has a state, only an earlier due date wins.
export function upsertLessonCard(db: Database.Database, userId: string, input: LessonCardInput): number {
  return upsertCard(db, userId, input);
}

// Startup migration only (migrateFlashcardReviewsToDeck): a review from before Accounts has no user yet (null).
export function upsertLegacyLessonCard(db: Database.Database, owner: string | null, input: LessonCardInput): number {
  return upsertCard(db, owner, input);
}

function upsertCard(db: Database.Database, userId: DeckOwner, input: LessonCardInput): number {
  const key = lessonCardKey(input.lemma);
  const existing = findItem(db, userId, key);
  const itemId = existing
    ? existing.id
    : Number(
        db
          .prepare(
            `INSERT INTO vocabulary_items (user_id, lemma, lemma_key, plural, meaning_en, meaning_de, source, source_ref, status, created_at)
             VALUES (?, ?, ?, ?, ?, '', 'lesson', ?, 'learning', ?)`
          )
          .run(userId, input.lemma, key, input.plural, input.meaningEn, input.exerciseId, input.at).lastInsertRowid
      );
  const current = db.prepare('SELECT next_due_at FROM vocabulary_srs_state WHERE item_id = ? AND user_id IS ?').get(itemId, userId) as
    | { next_due_at: string }
    | undefined;
  activate(db, userId, itemId, input.state, input.at);
  if (current && input.state.nextDueAt < current.next_due_at) {
    db.prepare('UPDATE vocabulary_srs_state SET next_due_at = ?, updated_at = ? WHERE item_id = ? AND user_id IS ?').run(
      input.state.nextDueAt,
      input.at,
      itemId,
      userId
    );
  }
  return itemId;
}

// B1: only flashcards of `skill = 'vocabulary'` lessons belong in the deck. Shared content: no user.
export function vocabularyCardContent(db: Database.Database, exerciseId: string): { front: string; back: string } | null {
  const row = db
    .prepare(
      `SELECT e.content FROM exercises e JOIN lessons l ON l.id = e.lesson_id
       WHERE e.id = ? AND e.type = 'flashcard' AND l.skill = 'vocabulary'`
    )
    .get(exerciseId) as { content: string } | undefined;
  if (!row) return null;
  // A malformed card stays an exercise review, as the migration leaves it.
  let parsed: { front?: unknown; back?: unknown } | null;
  try {
    parsed = JSON.parse(row.content) as { front?: unknown; back?: unknown } | null;
  } catch {
    return null;
  }
  const front = parsed?.front;
  const back = parsed?.back;
  return typeof front === 'string' && front.trim() && typeof back === 'string' ? { front, back } : null;
}
