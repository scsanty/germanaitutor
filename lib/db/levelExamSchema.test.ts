import { describe, it, expect } from 'vitest';
import Database from 'better-sqlite3';
import { createDbClient } from './client';
import { runMigrations } from './schema';
import { testUser } from '@/test/users';

const columnsOf = (db: Database.Database, table: string) =>
  (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
const tableSql = (db: Database.Database, name: string) =>
  (db.prepare("SELECT sql FROM sqlite_master WHERE name = ?").get(name) as { sql: string } | undefined)?.sql;

const addExam = (db: Database.Database, id = 'telc-b1__x1') =>
  db.prepare("INSERT INTO exams (id, format_id, kind, review_status, created_at) VALUES (?, 'telc-b1', 'reserved', 'approved', 'now')").run(id);
const addSitting = (db: Database.Database, block: string, status: string) =>
  db
    .prepare("INSERT INTO exam_sittings (user_id, exam_id, format_id, block, status, started_at) VALUES ('test-user', 'telc-b1__x1', 'telc-b1', ?, ?, 'now')")
    .run(block, status);
// An old teil_attempts table (before Accounts) has no user_id yet; a fresh one requires it.
const addAttempt = (db: Database.Database, kind: string) =>
  (db.prepare('PRAGMA table_info(teil_attempts)').all() as { name: string }[]).some((c) => c.name === 'user_id')
    ? db.prepare("INSERT INTO teil_attempts (user_id, format_id, part_id, kind, started_at) VALUES (?, 'telc-b1', 'lesen-1', ?, 'now')").run(testUser(db), kind)
    : db.prepare("INSERT INTO teil_attempts (format_id, part_id, kind, started_at) VALUES ('telc-b1', 'lesen-1', ?, 'now')").run(kind);

describe('level exam schema on a fresh database', () => {
  it('has the exam tables with their columns', () => {
    const db = createDbClient(':memory:');
    testUser(db);
    expect(columnsOf(db, 'exams')).toEqual(['id', 'format_id', 'kind', 'review_status', 'version', 'source', 'created_at']);
    expect(columnsOf(db, 'exam_sittings')).toEqual([
      'id', 'exam_id', 'format_id', 'block', 'status', 'started_at', 'deadline_at', 'finished_at',
      'notes', 'score', 'max_score', 'parts', 'grading_attempts', 'next_grading_at', 'user_id',
    ]);
    expect(columnsOf(db, 'level_clearances')).toEqual(['user_id', 'track', 'level', 'cleared_at']);
    expect(columnsOf(db, 'certificates')).toEqual([
      'id', 'level', 'holder_name', 'issued_at', 'written_percent', 'oral_percent', 'credential_jwt', 'user_id',
    ]);
    expect(columnsOf(db, 'teil_sets')).toContain('exam_id');
  });

  it('defaults an exam to version 1 from the bundle, and checks kind, review status and source', () => {
    const db = createDbClient(':memory:');
    testUser(db);
    addExam(db);
    expect(db.prepare('SELECT version, source FROM exams').get()).toEqual({ version: '1', source: 'bundled' });
    expect(() => db.prepare("INSERT INTO exams (id, format_id, kind, review_status, created_at) VALUES ('a', 'telc-b1', 'mock', 'approved', 'now')").run()).toThrow();
    expect(() => db.prepare("INSERT INTO exams (id, format_id, kind, review_status, created_at) VALUES ('b', 'telc-b1', 'generated', 'pending', 'now')").run()).toThrow();
    expect(() => db.prepare("INSERT INTO exams (id, format_id, kind, review_status, source, created_at) VALUES ('c', 'telc-b1', 'generated', 'unreviewed', 'web', 'now')").run()).toThrow();
    for (const source of ['uploaded', 'generated']) {
      db.prepare("INSERT INTO exams (id, format_id, kind, review_status, source, created_at) VALUES (?, 'telc-b1', 'generated', 'unreviewed', ?, 'now')").run(source, source);
    }
  });

  it('checks a sitting’s block and status, references its exam, and counts grading attempts from 0', () => {
    const db = createDbClient(':memory:');
    testUser(db);
    expect(() => addSitting(db, 'written', 'in_progress')).toThrow(/FOREIGN KEY/);
    addExam(db);
    addSitting(db, 'written', 'passed');
    expect(db.prepare('SELECT grading_attempts, next_grading_at FROM exam_sittings').get()).toEqual({ grading_attempts: 0, next_grading_at: null });
    expect(() => addSitting(db, 'listening', 'passed')).toThrow(/CHECK/);
    expect(() => addSitting(db, 'oral', 'abandoned')).toThrow(/CHECK/);
  });

  it('allows one open sitting per format and block (preparing, in progress or grading)', () => {
    const db = createDbClient(':memory:');
    testUser(db);
    addExam(db);
    addSitting(db, 'written', 'grading');
    for (const status of ['preparing', 'in_progress', 'grading']) expect(() => addSitting(db, 'written', status)).toThrow(/UNIQUE/);
    addSitting(db, 'oral', 'preparing');
    addSitting(db, 'written', 'failed');
    addSitting(db, 'written', 'passed');
  });

  // Accounts (B1): per user; rows not yet given to a user keep the single-learner key (lib/db/userScopeMigration.test.ts).
  it('keys level clearances by track and level', () => {
    const db = createDbClient(':memory:');
    testUser(db);
    db.prepare("INSERT INTO level_clearances (user_id, track, level, cleared_at) VALUES ('test-user', 'telc', 'B1', 'now')").run();
    expect(() => db.prepare("INSERT INTO level_clearances (user_id, track, level, cleared_at) VALUES ('test-user', 'telc', 'B1', 'later')").run()).toThrow(/UNIQUE/);
  });

  it('accepts exam attempts alongside practice and mock ones, and nothing else', () => {
    const db = createDbClient(':memory:');
    testUser(db);
    for (const kind of ['practice', 'mock', 'exam']) addAttempt(db, kind);
    expect(() => addAttempt(db, 'quiz')).toThrow(/CHECK/);
  });
});

// Preflight S3 / Section 7: a database from before the level exams keeps its attempts (same ids, so speech
// scopes `teil:<id>` stay valid) and its sets, gains `teil_sets.exam_id`, and then accepts 'exam' attempts.
describe('level exam migration from an older database', () => {
  const oldDb = () => {
    const db = new Database(':memory:');
    runMigrations(db);
    db.exec(`
      DROP TABLE teil_attempts;
      CREATE TABLE teil_attempts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        format_id TEXT NOT NULL, part_id TEXT NOT NULL, set_id TEXT,
        kind TEXT NOT NULL CHECK (kind IN ('practice','mock')),
        mock_id TEXT,
        score REAL, max_score REAL, overtime_seconds INTEGER,
        started_at TEXT NOT NULL, finished_at TEXT
      );
      ALTER TABLE teil_attempts ADD COLUMN answers TEXT;
      ALTER TABLE teil_attempts ADD COLUMN grading_started_at TEXT;
      ALTER TABLE teil_attempts ADD COLUMN result TEXT;
      DROP INDEX IF EXISTS idx_teil_sets_exam;
      ALTER TABLE teil_sets DROP COLUMN exam_id;
      DROP TABLE exam_sittings; DROP TABLE exams; DROP TABLE level_clearances; DROP TABLE certificates;
    `);
    db.prepare(
      "INSERT INTO teil_attempts (id, format_id, part_id, set_id, kind, mock_id, score, max_score, started_at, finished_at, answers, result) VALUES (7, 'telc-b1', 'lesen-1', 's1', 'practice', NULL, 20, 25, 'a', 'b', '[1]', NULL)"
    ).run();
    db.prepare(
      "INSERT INTO teil_attempts (id, format_id, part_id, set_id, kind, mock_id, score, max_score, started_at, finished_at, answers, result) VALUES (12, 'telc-b1', 'schreiben-1', 's2', 'mock', 'm1', NULL, NULL, 'c', NULL, NULL, '{\"g\":1}')"
    ).run();
    db.prepare("INSERT INTO teil_sets (id, format_id, part_id, status, content, created_at) VALUES ('s1', 'telc-b1', 'lesen-1', 'starter', '{}', 'now')").run();
    expect(() => addAttempt(db, 'exam')).toThrow(/CHECK/);
    return db;
  };

  it('rebuilds teil_attempts to accept exam attempts, keeping rows and ids', () => {
    const db = oldDb();
    runMigrations(db);
    expect(db.prepare('SELECT id, part_id, set_id, kind, mock_id, score, max_score, started_at, finished_at, answers, result FROM teil_attempts ORDER BY id').all()).toEqual([
      { id: 7, part_id: 'lesen-1', set_id: 's1', kind: 'practice', mock_id: null, score: 20, max_score: 25, started_at: 'a', finished_at: 'b', answers: '[1]', result: null },
      { id: 12, part_id: 'schreiben-1', set_id: 's2', kind: 'mock', mock_id: 'm1', score: null, max_score: null, started_at: 'c', finished_at: null, answers: null, result: '{"g":1}' },
    ]);
    expect(Number(addAttempt(db, 'exam').lastInsertRowid)).toBe(13);
    expect(() => addAttempt(db, 'quiz')).toThrow(/CHECK/);
  });

  // Final review Minor 3: a deleted top row's id is never reused (its stale `teil:<id>` clips would be inherited).
  it('keeps the AUTOINCREMENT high-water mark, so a deleted top id is not reused, even when run again', () => {
    const db = oldDb();
    db.prepare("INSERT INTO teil_attempts (id, format_id, part_id, kind, started_at) VALUES (20, 'telc-b1', 'sprechen-1', 'practice', 'd')").run();
    db.prepare('DELETE FROM teil_attempts WHERE id = 20').run();
    runMigrations(db);
    expect(Number(addAttempt(db, 'exam').lastInsertRowid)).toBe(21);
    runMigrations(db);
    expect(Number(addAttempt(db, 'exam').lastInsertRowid)).toBe(22);
    expect(db.prepare("SELECT name, seq FROM sqlite_sequence WHERE name LIKE 'teil_attempts%'").all()).toEqual([{ name: 'teil_attempts', seq: 22 }]);
  });

  it('adds teil_sets.exam_id, keeping the sets, and creates the exam tables', () => {
    const db = oldDb();
    runMigrations(db);
    expect(columnsOf(db, 'teil_sets')).toContain('exam_id');
    expect(db.prepare('SELECT id, status, exam_id FROM teil_sets').all()).toEqual([{ id: 's1', status: 'starter', exam_id: null }]);
    for (const t of ['exams', 'exam_sittings', 'level_clearances', 'certificates']) expect(tableSql(db, t)).toBeDefined();
  });

  it('is idempotent', () => {
    const db = oldDb();
    runMigrations(db);
    const before = tableSql(db, 'teil_attempts');
    runMigrations(db);
    expect(tableSql(db, 'teil_attempts')).toBe(before);
    expect(db.prepare('SELECT COUNT(*) AS n FROM teil_attempts').get()).toEqual({ n: 2 });
  });
});
