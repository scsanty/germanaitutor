import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { SINGLETON_ID_DROPPED } from '@/lib/db/userScopeMigration';

// A single-learner database from before Accounts (preflight I3, B8): the frozen pre-Accounts schema, with a row in
// every per-user table (and freestyle_messages), the parents they point at, and AUTOINCREMENT high-water marks above
// the highest id (as after deleting the newest row), so a migration that reuses an id is caught.
export function openSingleUserDb(): Database.Database {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  db.exec(readFileSync(path.join(__dirname, 'fixtures/single-user-schema.sql'), 'utf8'));
  db.exec(`
    INSERT INTO milestones (id, track, level, title) VALUES ('m1', 'generic', 'A1', 'M');
    INSERT INTO lessons (id, track, source_level, skill, title) VALUES ('l1', 'generic', 'A1', 'grammar', 'L1'), ('l2', 'generic', 'A1', 'grammar', 'L2');
    INSERT INTO exercises (id, lesson_id, type, content) VALUES ('e1', 'l1', 'multiple_choice', '{}');
    INSERT INTO practice_exercises (id, lesson_id, type, content, created_at) VALUES ('p1', 'l1', 'multiple_choice', '{}', 'now');
    INSERT INTO teil_sets (id, format_id, part_id, status, content, created_at) VALUES ('s1', 'telc_b1', 'lesen_1', 'starter', '{}', 'now');
    INSERT INTO exams (id, format_id, kind, review_status, created_at) VALUES ('x1', 'telc_b1', 'reserved', 'approved', 'now');

    INSERT INTO profile (id, display_name, active_level) VALUES (1, 'Anna', 'B1');
    INSERT INTO provider_connections (provider_type, label) VALUES ('anthropic', 'old'), ('openai', 'mine');
    DELETE FROM provider_connections WHERE label = 'old';
    INSERT INTO provider_usage (connection_id, date, request_count) VALUES (2, '2026-01-01', 3);
    INSERT INTO memory_store (entity_type, entity_key, value) VALUES ('t', 'k', '1');
    INSERT INTO lesson_attempts (exercise_id, lesson_id, source, result, answered_at, answered_on) VALUES ('e1', 'l1', 'lesson', 'correct', 'now', '2026-01-01');
    INSERT INTO lesson_completions (lesson_id, completed_at) VALUES ('l1', 'now');
    INSERT INTO exercise_srs_state (exercise_id, next_due_at, updated_at) VALUES ('e1', 'now', 'now');
    INSERT INTO lesson_chat_messages (lesson_id, exercise_id, role, content, created_at) VALUES ('l1', 'e1', 'user', 'hi', 'now');
    INSERT INTO milestone_testouts (milestone_id, status, exercise_ids, started_at) VALUES ('m1', 'in_progress', '[]', 'now');
    INSERT INTO placement_session (id, started_at, next_position, score, mistakes, answers) VALUES (1, 'now', 2, 1, 0, '[]');
    INSERT INTO placement_best_result (id, score, max_score, placed_level, stop_reason, taken_at) VALUES (1, 4, 5, 'B1', 'finished', 'now');
    INSERT INTO practice_seen (practice_exercise_id, served_at) VALUES ('p1', 'now');
    INSERT INTO freestyle_sessions (mode, level, started_at) VALUES ('conversation', 'A1', 'now');
    INSERT INTO freestyle_messages (session_id, role, content, created_at) VALUES (1, 'user', 'hallo', 'now');
    INSERT INTO vocabulary_items (lemma, lemma_key, meaning_en, source, status, created_at) VALUES ('Haus', 'haus', 'house', 'manual', 'learning', 'now');
    INSERT INTO vocabulary_srs_state (item_id, repetitions, ease_factor, interval_days, next_due_at, updated_at) VALUES (1, 1, 2.5, 1, 'now', 'now');
    INSERT INTO vocabulary_answers (item_id, rating, answered_on, answered_at) VALUES (1, 'knew', '2026-01-01', 'now');
    INSERT INTO teil_seen (set_id, seen_at) VALUES ('s1', 'now');
    INSERT INTO teil_attempts (format_id, part_id, set_id, kind, started_at) VALUES ('telc_b1', 'lesen_1', 's1', 'practice', 'now');
    INSERT INTO exam_sittings (exam_id, format_id, block, status, started_at) VALUES ('x1', 'telc_b1', 'written', 'in_progress', 'now');
    INSERT INTO level_clearances (track, level, cleared_at) VALUES ('telc', 'B1', 'now');
    INSERT INTO certificates (id, level, holder_name, issued_at, written_percent, oral_percent, credential_jwt) VALUES ('c1', 'B1', 'Anna', 'now', 80, 75, 'jwt');
    INSERT INTO speech_clips (id, scope, role, created_at) VALUES ('k1', 'teil:1', 'student', 'now');
    INSERT INTO error_log (source, category, wrong, "right", created_at) VALUES ('lesson', 'grammar', 'a', 'b', 'now');
    UPDATE sqlite_sequence SET seq = seq + 40;
  `);
  return db;
}

export type Snapshot = Record<string, Record<string, unknown>[]>;

// Every row of each table, in rowid order, without user_id, so rows can be compared across the migration.
export function snapshotRows(db: Database.Database, tables: readonly string[]): Snapshot {
  const out: Snapshot = {};
  for (const table of tables) {
    const rows = db.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all() as Record<string, unknown>[];
    // Tasks 5 and 6 dropped the interim singleton id of profile and the placement tables; every other column is kept.
    out[table] = rows.map(({ user_id: _ignored, ...rest }) => {
      if (SINGLETON_ID_DROPPED.includes(table as (typeof SINGLETON_ID_DROPPED)[number])) delete rest.id;
      return rest;
    });
  }
  return out;
}

export function sequences(db: Database.Database): Record<string, number> {
  const rows = db.prepare('SELECT name, seq FROM sqlite_sequence').all() as { name: string; seq: number }[];
  return Object.fromEntries(rows.map((r) => [r.name, r.seq]));
}

// The table's primary key columns in key order, and each unique index as its columns plus its WHERE clause.
export function keyShape(db: Database.Database, table: string) {
  const info = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string; pk: number }[];
  const pk = info.filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk).map((c) => c.name);
  const list = db.prepare(`PRAGMA index_list(${table})`).all() as { name: string; unique: number; origin: string; partial: number }[];
  const uniques = list
    .filter((i) => i.unique && i.origin !== 'pk')
    .map((i) => {
      const cols = (db.prepare(`PRAGMA index_info("${i.name}")`).all() as { name: string }[]).map((c) => c.name).join(',');
      const sql = (db.prepare("SELECT sql FROM sqlite_master WHERE name = ?").get(i.name) as { sql: string | null } | undefined)?.sql ?? '';
      const where = /\bWHERE\b([\s\S]*)$/i.exec(sql)?.[1].replace(/\s+/g, ' ').trim();
      return where ? `${cols} WHERE ${where}` : cols;
    })
    .sort();
  return { pk, uniques };
}
