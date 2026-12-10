import { USER_ID_COLUMN } from './userScope';

// Preflight B1: the per-user tables whose own key changes, as a fresh install creates them. An older table is rebuilt
// to this shape once (lib/db/userScopeMigration.ts). Every other per-user table just gains USER_ID_COLUMN at its end.
//
// Task 4 interim: profile and the two placement tables keep their old singleton `id` (= 1) as a nullable UNIQUE
// column, because their services still address the row by it until Tasks 5 and 6 scope them by user. A new user's
// row has id NULL. Task 5 / Task 6 drop the column when they move the queries to user_id.
const USER_PK = 'user_id TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE';

export const REKEYED_TABLES: Record<string, string> = {
  profile: `CREATE TABLE IF NOT EXISTS profile (
      ${USER_PK},
      id INTEGER UNIQUE CHECK (id = 1),
      display_name TEXT NOT NULL DEFAULT '',
      ui_language TEXT NOT NULL DEFAULT 'en' CHECK (ui_language IN ('en','de')),
      active_track TEXT NOT NULL DEFAULT 'generic' CHECK (active_track IN ('generic','telc','goethe')),
      active_level TEXT NOT NULL DEFAULT 'A1' CHECK (active_level IN ('A1','A2','B1','B2','C1')),
      theme TEXT NOT NULL DEFAULT 'dark' CHECK (theme IN ('dark','light','system')),
      sound_enabled INTEGER NOT NULL DEFAULT 1,
      onboarding_complete INTEGER NOT NULL DEFAULT 0,
      highest_unlocked_level TEXT NOT NULL DEFAULT 'A1' CHECK (highest_unlocked_level IN ('A1','A2','B1','B2','C1')),
      placement_status TEXT NOT NULL DEFAULT 'pending' CHECK (placement_status IN ('pending','skipped','taken')),
      unlock_notice_level TEXT CHECK (unlock_notice_level IN ('A2','B1','B2','C1')),
      onboarding_choices_saved INTEGER NOT NULL DEFAULT 0,
      daily_review_cap INTEGER NOT NULL DEFAULT 50 CHECK (daily_review_cap BETWEEN 1 AND 500),
      new_words_per_day INTEGER NOT NULL DEFAULT 10 CHECK (new_words_per_day BETWEEN 0 AND 50),
      deck_review_cap INTEGER NOT NULL DEFAULT 50 CHECK (deck_review_cap BETWEEN 1 AND 500),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
  memory_store: `CREATE TABLE IF NOT EXISTS memory_store (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ${USER_ID_COLUMN},
      entity_type TEXT NOT NULL,
      entity_key TEXT NOT NULL,
      value TEXT NOT NULL,
      updated_by_provider TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, entity_type, entity_key)
    )`,
  placement_session: `CREATE TABLE IF NOT EXISTS placement_session (
      ${USER_PK},
      id INTEGER UNIQUE CHECK (id = 1),
      started_at TEXT NOT NULL,
      next_position INTEGER NOT NULL,
      score REAL NOT NULL,
      mistakes INTEGER NOT NULL,
      answers TEXT NOT NULL,
      served_ids TEXT NOT NULL DEFAULT '[]'
    )`,
  placement_best_result: `CREATE TABLE IF NOT EXISTS placement_best_result (
      ${USER_PK},
      id INTEGER UNIQUE CHECK (id = 1),
      score REAL NOT NULL,
      max_score REAL NOT NULL,
      placed_level TEXT NOT NULL CHECK (placed_level IN ('A1','A2','B1','B2','C1')),
      stop_reason TEXT NOT NULL CHECK (stop_reason IN ('beyond_my_knowledge','five_mistakes','finished')),
      taken_at TEXT NOT NULL
    )`,
  lesson_completions: `CREATE TABLE IF NOT EXISTS lesson_completions (
      ${USER_ID_COLUMN},
      lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      completed_at TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'lesson' CHECK (source IN ('lesson','testout')),
      PRIMARY KEY (user_id, lesson_id)
    )`,
  exercise_srs_state: `CREATE TABLE IF NOT EXISTS exercise_srs_state (
      ${USER_ID_COLUMN},
      exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
      repetitions INTEGER NOT NULL DEFAULT 0,
      ease_factor REAL NOT NULL DEFAULT 2.5,
      interval_days REAL NOT NULL DEFAULT 0,
      next_due_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (user_id, exercise_id)
    )`,
  practice_seen: `CREATE TABLE IF NOT EXISTS practice_seen (
      ${USER_ID_COLUMN},
      practice_exercise_id TEXT NOT NULL REFERENCES practice_exercises(id) ON DELETE CASCADE,
      served_at TEXT NOT NULL,
      PRIMARY KEY (user_id, practice_exercise_id)
    )`,
  vocabulary_items: `CREATE TABLE IF NOT EXISTS vocabulary_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ${USER_ID_COLUMN},
      lemma TEXT NOT NULL,
      lemma_key TEXT NOT NULL,
      part_of_speech TEXT,
      plural TEXT,
      meaning_en TEXT NOT NULL,
      meaning_de TEXT NOT NULL DEFAULT '',
      example TEXT,
      level TEXT CHECK (level IS NULL OR level IN ('A1','A2','B1','B2','C1')),
      source TEXT NOT NULL CHECK (source IN ('starter','lesson','freestyle','manual')),
      source_ref TEXT,
      status TEXT NOT NULL CHECK (status IN ('not_started','learning')),
      introduced_on TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(user_id, lemma_key)
    )`,
  teil_seen: `CREATE TABLE IF NOT EXISTS teil_seen (
      ${USER_ID_COLUMN},
      set_id TEXT NOT NULL REFERENCES teil_sets(id) ON DELETE CASCADE,
      seen_at TEXT NOT NULL,
      PRIMARY KEY (user_id, set_id)
    )`,
  level_clearances: `CREATE TABLE IF NOT EXISTS level_clearances (
      ${USER_ID_COLUMN},
      track TEXT NOT NULL, level TEXT NOT NULL, cleared_at TEXT NOT NULL,
      PRIMARY KEY (user_id, track, level)
    )`,
};

const OPEN_SITTING = "status IN ('preparing','in_progress','grading')";

// The per-user indexes (B1, S13), by name. An older index of the same name without user_id is dropped first.
export const USER_SCOPE_INDEXES: Record<string, string> = {
  idx_freestyle_one_open: 'CREATE UNIQUE INDEX IF NOT EXISTS idx_freestyle_one_open ON freestyle_sessions(user_id, mode)',
  idx_testouts_one_open:
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_testouts_one_open ON milestone_testouts(user_id, milestone_id) WHERE status = 'in_progress'",
  // At most one open sitting per user, format and block, even from two tabs.
  idx_exam_sittings_open: `CREATE UNIQUE INDEX IF NOT EXISTS idx_exam_sittings_open ON exam_sittings(user_id, format_id, block) WHERE ${OPEN_SITTING}`,
  idx_exam_sittings_user: 'CREATE INDEX IF NOT EXISTS idx_exam_sittings_user ON exam_sittings(user_id, format_id, block, status)',
  idx_certificates_user_level: 'CREATE UNIQUE INDEX IF NOT EXISTS idx_certificates_user_level ON certificates(user_id, level)',
};

// Task 4 interim (until the NOT NULL step, and for fresh databases until Task 7 makes user_id NOT NULL): rows not yet
// given to a user keep the old single-learner keys among themselves, so the services that Tasks 5–7 scope still find
// their one row and never double it. SQLite treats NULLs in a key as distinct, so the per-user keys alone wouldn't.
// Each holds only while user_id IS NULL; the NOT NULL step drops them all (names start with idx_unowned_).
export const UNOWNED_ROW_INDEXES: Record<string, { table: string; columns: string; where?: string }> = {
  idx_unowned_lesson_completions: { table: 'lesson_completions', columns: 'lesson_id' },
  idx_unowned_exercise_srs_state: { table: 'exercise_srs_state', columns: 'exercise_id' },
  idx_unowned_practice_seen: { table: 'practice_seen', columns: 'practice_exercise_id' },
  idx_unowned_teil_seen: { table: 'teil_seen', columns: 'set_id' },
  idx_unowned_level_clearances: { table: 'level_clearances', columns: 'track, level' },
  idx_unowned_vocabulary_items: { table: 'vocabulary_items', columns: 'lemma_key' },
  idx_unowned_memory_store: { table: 'memory_store', columns: 'entity_type, entity_key' },
  idx_unowned_freestyle_one_open: { table: 'freestyle_sessions', columns: 'mode' },
  idx_unowned_testouts_one_open: { table: 'milestone_testouts', columns: 'milestone_id', where: "status = 'in_progress'" },
  idx_unowned_exam_sittings_open: { table: 'exam_sittings', columns: 'format_id, block', where: OPEN_SITTING },
};

export function unownedIndexSql(name: string): string {
  const { table, columns, where } = UNOWNED_ROW_INDEXES[name];
  return `CREATE UNIQUE INDEX IF NOT EXISTS ${name} ON ${table}(${columns}) WHERE ${where ? `${where} AND ` : ''}user_id IS NULL`;
}
