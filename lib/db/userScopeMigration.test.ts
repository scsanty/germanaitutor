import { describe, it, expect, vi, afterEach } from 'vitest';
import Database from 'better-sqlite3';
import { runMigrations } from './schema';
import { PER_USER_TABLES } from './userScope';
import { setupOwner } from '@/lib/auth/setup';
import { createTestUser } from '@/test/users';
import { keyShape, openSingleUserDb, sequences, snapshotRows } from '@/test/singleUserDb';

const OPEN_SITTING = "status IN ('preparing','in_progress','grading')";
// B1: the keys that must hold per user. Every other per-user table has no unique key of its own.
const KEYS: Record<string, { pk: string[]; uniques: string[] }> = {
  profile: { pk: ['user_id'], uniques: [] },
  placement_session: { pk: ['user_id'], uniques: [] },
  placement_best_result: { pk: ['user_id'], uniques: [] },
  lesson_completions: { pk: ['user_id', 'lesson_id'], uniques: [] },
  exercise_srs_state: { pk: ['user_id', 'exercise_id'], uniques: [] },
  practice_seen: { pk: ['user_id', 'practice_exercise_id'], uniques: [] },
  teil_seen: { pk: ['user_id', 'set_id'], uniques: [] },
  level_clearances: { pk: ['user_id', 'track', 'level'], uniques: [] },
  vocabulary_items: { pk: ['id'], uniques: ['user_id,lemma_key'] },
  memory_store: { pk: ['id'], uniques: ['user_id,entity_type,entity_key'] },
  freestyle_sessions: { pk: ['id'], uniques: ['user_id,mode'] },
  milestone_testouts: { pk: ['id'], uniques: ["user_id,milestone_id WHERE status = 'in_progress'"] },
  exam_sittings: { pk: ['id'], uniques: [`user_id,format_id,block WHERE ${OPEN_SITTING}`] },
  certificates: { pk: ['id'], uniques: ['user_id,level'] },
};

// The interim NULL-bucket indexes (Task 4 → end of Task 7) are left out: they go with the NOT NULL step.
const finalKeys = (db: Database.Database, table: string) => {
  const shape = keyShape(db, table);
  return { pk: shape.pk, uniques: shape.uniques.filter((u) => !u.endsWith('user_id IS NULL')) };
};
const userIdColumn = (db: Database.Database, table: string) =>
  (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string; notnull: number }[]).find((c) => c.name === 'user_id');
const schemaSql = (db: Database.Database) =>
  db.prepare("SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_autoindex%' ORDER BY name").all();
const count = (db: Database.Database, sql: string, ...args: unknown[]) => (db.prepare(sql).get(...args) as { n: number }).n;

afterEach(() => vi.restoreAllMocks());

describe('PER_USER_TABLES', () => {
  it('lists the 23 per-user tables of preflight B1: every one but freestyle_messages, scoped through its session', () => {
    expect([...PER_USER_TABLES].sort()).toEqual(
      [
        'profile', 'provider_connections', 'provider_usage', 'memory_store', 'lesson_attempts', 'lesson_completions',
        'exercise_srs_state', 'lesson_chat_messages', 'milestone_testouts', 'placement_session', 'placement_best_result',
        'practice_seen', 'freestyle_sessions', 'vocabulary_items', 'vocabulary_srs_state', 'vocabulary_answers', 'teil_seen',
        'teil_attempts', 'exam_sittings', 'level_clearances', 'certificates', 'speech_clips', 'error_log',
      ].sort(),
    );
  });
});

describe('a fresh install', () => {
  // B8, end of Task 7: a fresh install is NOT NULL from its CREATE TABLE statements; only an older database's ALTERed
  // columns start nullable (controller ruling: USER_ID_COLUMN stays nullable).
  it('creates every per-user table with user_id NOT NULL, the per-user keys, and the user index on sittings', () => {
    const db = new Database(':memory:');
    runMigrations(db);
    for (const table of PER_USER_TABLES) expect(userIdColumn(db, table), table).toMatchObject({ notnull: 1 });
    expect(userIdColumn(db, 'freestyle_messages')).toBeUndefined();
    for (const [table, keys] of Object.entries(KEYS)) expect(finalKeys(db, table), table).toEqual(keys);
    const userIndex = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'idx_exam_sittings_user'").get() as { sql: string };
    expect(userIndex.sql).toMatch(/exam_sittings\(user_id, format_id, block, status\)/);
    const sql = schemaSql(db);
    runMigrations(db);
    expect(schemaSql(db)).toEqual(sql);
  });

  it('has no interim unowned-row indexes, refuses a row without a user, and a later start changes nothing', () => {
    const db = new Database(':memory:');
    runMigrations(db);
    const sql = schemaSql(db);
    expect(db.prepare("SELECT name FROM sqlite_master WHERE name LIKE 'idx_unowned_%'").all()).toEqual([]);
    expect(() => db.prepare("INSERT INTO level_clearances (track, level, cleared_at) VALUES ('telc', 'B1', 'now')").run()).toThrow(/NOT NULL/);
    runMigrations(db);
    expect(schemaSql(db)).toEqual(sql);
  });
});

describe('an existing single-learner database', () => {
  const ALL = [...PER_USER_TABLES, 'freestyle_messages'];

  it('keeps every row and id, rebuilds every per-user key, and reuses no AUTOINCREMENT id', () => {
    const db = openSingleUserDb();
    for (const table of ALL) expect(count(db, `SELECT COUNT(*) AS n FROM ${table}`), table).toBeGreaterThan(0);
    const before = snapshotRows(db, ALL);
    const seqBefore = sequences(db);
    runMigrations(db);
    expect(snapshotRows(db, ALL)).toEqual(before);
    for (const table of PER_USER_TABLES) {
      expect(count(db, `SELECT COUNT(*) AS n FROM ${table} WHERE user_id IS NOT NULL`), table).toBe(0);
    }
    for (const [table, keys] of Object.entries(KEYS)) expect(finalKeys(db, table), table).toEqual(keys);
    expect(db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'idx_exam_sittings_user'").get()).toBeDefined();
    const seqAfter = sequences(db);
    for (const [table, seq] of Object.entries(seqBefore)) expect(seqAfter[table], table).toBe(seq);
    // A new row in a rebuilt AUTOINCREMENT table continues above the old high-water mark.
    const item = db.prepare("INSERT INTO vocabulary_items (lemma, lemma_key, meaning_en, source, status, created_at) VALUES ('Baum', 'baum', 'tree', 'manual', 'learning', 'now')").run();
    expect(Number(item.lastInsertRowid)).toBe(seqBefore.vocabulary_items + 1);
    const memory = db.prepare("INSERT INTO memory_store (entity_type, entity_key, value) VALUES ('t', 'k2', '2')").run();
    expect(Number(memory.lastInsertRowid)).toBe(seqBefore.memory_store + 1);
    expect(db.pragma('foreign_key_check')).toEqual([]);
    expect(db.pragma('foreign_keys', { simple: true })).toBe(1);
  });

  it('migrates once: a second start changes nothing', () => {
    const db = openSingleUserDb();
    runMigrations(db);
    const sql = schemaSql(db);
    const rows = snapshotRows(db, ALL);
    runMigrations(db);
    expect(schemaSql(db)).toEqual(sql);
    expect(snapshotRows(db, ALL)).toEqual(rows);
  });

  it('gives every row to the Owner at setup, in the same transaction', async () => {
    const db = openSingleUserDb();
    runMigrations(db);
    const { userId } = await setupOwner({ email: 'anna@example.com', password: 'a long password', name: 'Anna' }, db);
    for (const table of PER_USER_TABLES) {
      expect(count(db, `SELECT COUNT(*) AS n FROM ${table}`), table).toBeGreaterThan(0);
      expect(count(db, `SELECT COUNT(*) AS n FROM ${table} WHERE user_id IS NOT ? OR user_id IS NULL`, userId), table).toBe(0);
    }
    expect(db.prepare('SELECT display_name, active_level FROM profile WHERE user_id = ?').get(userId)).toEqual({ display_name: 'Anna', active_level: 'B1' });
  });

  it('rolls the Owner back when the assignment fails', async () => {
    const db = openSingleUserDb();
    runMigrations(db);
    db.exec(`CREATE TRIGGER no_assign BEFORE UPDATE OF user_id ON error_log BEGIN SELECT RAISE(ABORT, 'boom'); END;`);
    await expect(setupOwner({ email: 'anna@example.com', password: 'a long password', name: 'Anna' }, db)).rejects.toThrow('boom');
    expect(count(db, 'SELECT COUNT(*) AS n FROM "user"')).toBe(0);
    expect(count(db, 'SELECT COUNT(*) AS n FROM profile WHERE user_id IS NOT NULL')).toBe(0);
  });
});

describe('Task 5: the admin password table', () => {
  it('is dropped from an older database', () => {
    const db = openSingleUserDb();
    expect(db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'admin_auth'").get()).toBeDefined();
    runMigrations(db);
    expect(db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'admin_auth'").get()).toBeUndefined();
  });
});

describe("Task 5: profile's interim singleton id", () => {
  it('is dropped from a Task 4 database, keeping the rows, NOT NULL and the other columns', async () => {
    const db = new Database(':memory:');
    runMigrations(db);
    const sql = (db.prepare("SELECT sql FROM sqlite_master WHERE name = 'profile'").get() as { sql: string }).sql;
    expect(sql).not.toMatch(/\bid INTEGER/);
    db.pragma('foreign_keys = OFF');
    db.exec(`DROP TABLE profile; ${sql.replace(/(user_id TEXT (?:NOT NULL )?PRIMARY KEY[^,]*,)/, '$1\n      id INTEGER UNIQUE CHECK (id = 1),')}`);
    db.pragma('foreign_keys = ON');
    const { id } = await createTestUser(db, { name: 'Anna' });
    db.prepare('UPDATE profile SET id = 1, active_level = ? WHERE user_id = ?').run('B1', id);
    runMigrations(db);
    const columns = (db.prepare('PRAGMA table_info(profile)').all() as { name: string; notnull: number }[]);
    expect(columns.map((c) => c.name)).not.toContain('id');
    expect(columns.find((c) => c.name === 'user_id')).toMatchObject({ notnull: 1 });
    expect(db.prepare('SELECT display_name, active_level FROM profile WHERE user_id = ?').get(id)).toEqual({ display_name: 'Anna', active_level: 'B1' });
    const after = schemaSql(db);
    runMigrations(db);
    expect(schemaSql(db)).toEqual(after);
  });
});

describe('the NOT NULL step at the next start', () => {
  const ownerDb = async () => {
    const db = openSingleUserDb();
    runMigrations(db);
    const { userId } = await setupOwner({ email: 'anna@example.com', password: 'a long password', name: 'Anna' }, db);
    return { db, userId };
  };

  it('makes user_id NOT NULL in every per-user table, keeping rows, keys and high-water marks, once', async () => {
    const { db, userId } = await ownerDb();
    const ALL = [...PER_USER_TABLES, 'freestyle_messages'];
    const rows = snapshotRows(db, ALL);
    const seq = sequences(db);
    runMigrations(db);
    for (const table of PER_USER_TABLES) {
      expect(userIdColumn(db, table), table).toMatchObject({ notnull: 1 });
      expect(count(db, `SELECT COUNT(*) AS n FROM ${table} WHERE user_id IS NOT ?`, userId), table).toBe(0);
      expect(keyShape(db, table).uniques.filter((u) => u.endsWith('user_id IS NULL')), table).toEqual([]);
    }
    expect(snapshotRows(db, ALL)).toEqual(rows);
    expect(sequences(db)).toEqual(seq);
    for (const [table, keys] of Object.entries(KEYS)) expect(keyShape(db, table), table).toEqual(keys);
    for (const name of ['idx_lesson_attempts_exercise', 'idx_vocab_answers_day', 'idx_speech_clips_scope', 'idx_exam_sittings_format', 'idx_error_log_created']) {
      expect(db.prepare('SELECT 1 FROM sqlite_master WHERE name = ?').get(name), name).toBeDefined();
    }
    expect(() => db.prepare("INSERT INTO lesson_completions (lesson_id, completed_at) VALUES ('l2', 'now')").run()).toThrow(/NOT NULL/);
    expect(() => db.prepare("INSERT INTO error_log (source, category, wrong, \"right\", created_at) VALUES ('lesson', 'g', 'a', 'b', 'now')").run()).toThrow(/NOT NULL/);
    expect(db.pragma('foreign_key_check')).toEqual([]);
    const sql = schemaSql(db);
    runMigrations(db);
    expect(schemaSql(db)).toEqual(sql);
  });

  it('gives rows left without a user to their parent row’s user, then to the earliest Owner, with a warning', async () => {
    const { db, userId } = await ownerDb();
    const other = await createTestUser(db, { roles: ['student'] });
    db.prepare("INSERT INTO vocabulary_items (user_id, lemma, lemma_key, meaning_en, source, status, created_at) VALUES (?, 'Tisch', 'tisch', 'table', 'manual', 'learning', 'now')").run(other.id);
    const item = (db.prepare("SELECT id FROM vocabulary_items WHERE lemma_key = 'tisch'").get() as { id: number }).id;
    db.prepare("INSERT INTO vocabulary_answers (item_id, rating, answered_on, answered_at) VALUES (?, 'knew', 'd', 'now')").run(item);
    db.prepare("INSERT INTO lesson_completions (lesson_id, completed_at) VALUES ('l2', 'now')").run();
    // A stray row that duplicates one the Owner already has: the Owner's own row wins.
    db.prepare("INSERT INTO lesson_completions (lesson_id, completed_at) VALUES ('l1', 'stray')").run();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    runMigrations(db);
    expect(db.prepare('SELECT user_id FROM vocabulary_answers WHERE item_id = ?').get(item)).toEqual({ user_id: other.id });
    expect(db.prepare('SELECT lesson_id, user_id, completed_at FROM lesson_completions ORDER BY lesson_id').all()).toEqual([
      { lesson_id: 'l1', user_id: userId, completed_at: 'now' },
      { lesson_id: 'l2', user_id: userId, completed_at: 'now' },
    ]);
    expect(warn).toHaveBeenCalled();
    expect(warn.mock.calls.flat().join(' ')).toMatch(/lesson_completions/);
  });
});

describe('per-user keys', () => {
  it('let two users hold the same lesson, review, word, set, clearance, seen item, memory and open sittings', async () => {
    const db = new Database(':memory:');
    runMigrations(db);
    db.exec(`INSERT INTO milestones (id, track, level, title) VALUES ('m1', 'generic', 'A1', 'M');
      INSERT INTO lessons (id, track, source_level, skill, title) VALUES ('l1', 'generic', 'A1', 'grammar', 'L');
      INSERT INTO exercises (id, lesson_id, type, content) VALUES ('e1', 'l1', 'multiple_choice', '{}');
      INSERT INTO practice_exercises (id, lesson_id, type, content, created_at) VALUES ('p1', 'l1', 'multiple_choice', '{}', 'now');
      INSERT INTO teil_sets (id, format_id, part_id, status, content, created_at) VALUES ('s1', 'telc_b1', 'lesen_1', 'starter', '{}', 'now');
      INSERT INTO exams (id, format_id, kind, review_status, created_at) VALUES ('x1', 'telc_b1', 'reserved', 'approved', 'now');`);
    const inserts = [
      "INSERT INTO lesson_completions (user_id, lesson_id, completed_at) VALUES (?, 'l1', 'now')",
      "INSERT INTO exercise_srs_state (user_id, exercise_id, next_due_at, updated_at) VALUES (?, 'e1', 'now', 'now')",
      "INSERT INTO practice_seen (user_id, practice_exercise_id, served_at) VALUES (?, 'p1', 'now')",
      "INSERT INTO teil_seen (user_id, set_id, seen_at) VALUES (?, 's1', 'now')",
      "INSERT INTO level_clearances (user_id, track, level, cleared_at) VALUES (?, 'telc', 'B1', 'now')",
      "INSERT INTO vocabulary_items (user_id, lemma, lemma_key, meaning_en, source, status, created_at) VALUES (?, 'Haus', 'haus', 'house', 'manual', 'learning', 'now')",
      "INSERT INTO memory_store (user_id, entity_type, entity_key, value) VALUES (?, 't', 'k', '1')",
      "INSERT INTO freestyle_sessions (user_id, mode, level, started_at) VALUES (?, 'conversation', 'A1', 'now')",
      "INSERT INTO milestone_testouts (user_id, milestone_id, status, exercise_ids, started_at) VALUES (?, 'm1', 'in_progress', '[]', 'now')",
      "INSERT INTO exam_sittings (user_id, exam_id, format_id, block, status, started_at) VALUES (?, 'x1', 'telc_b1', 'written', 'in_progress', 'now')",
      "INSERT INTO certificates (user_id, id, level, holder_name, issued_at, written_percent, oral_percent, credential_jwt) VALUES (?, ? || '-c', 'B1', 'n', 'now', 1, 1, 'j')",
      "INSERT INTO placement_best_result (user_id, score, max_score, placed_level, stop_reason, taken_at) VALUES (?, 1, 2, 'A1', 'finished', 'now')",
    ];
    const a = await createTestUser(db);
    const b = await createTestUser(db);
    for (const sql of inserts) {
      const args = (id: string) => (sql.includes("? || '-c'") ? [id, id] : [id]);
      db.prepare(sql).run(...args(a.id));
      expect(() => db.prepare(sql).run(...args(b.id)), sql).not.toThrow();
      expect(() => db.prepare(sql).run(...args(b.id).map((v, i) => (i === 1 ? `${v}x` : v))), sql).toThrow(/UNIQUE/);
    }
    // createTestUser gave each a profile row; a second one for the same user is refused.
    expect(count(db, 'SELECT COUNT(*) AS n FROM profile WHERE user_id IN (?, ?)', a.id, b.id)).toBe(2);
    expect(() => db.prepare('INSERT INTO profile (user_id) VALUES (?)').run(a.id)).toThrow(/UNIQUE/);
  });

  it('createTestUser gives the user a profile row named after them', async () => {
    const db = new Database(':memory:');
    runMigrations(db);
    const user = await createTestUser(db, { name: 'Ben' });
    expect(db.prepare('SELECT display_name FROM profile WHERE user_id = ?').get(user.id)).toEqual({ display_name: 'Ben' });
  });
});

// Fix round 1 (I1): a stray parent row that repeats one the Owner has is removed with foreign keys OFF, so its
// children must move to the kept row (or go, where their own key forbids it), or the app could never start again.
describe('the NOT NULL step with duplicated parent rows', () => {
  const ownerDb = async () => {
    const db = openSingleUserDb();
    runMigrations(db);
    const { userId } = await setupOwner({ email: 'anna@example.com', password: 'a long password', name: 'Anna' }, db);
    return { db, userId };
  };

  it('moves a stray word’s answers to the Owner’s word, drops its review state (the Owner has one), and starts again', async () => {
    const { db, userId } = await ownerDb();
    const stray = Number(
      db.prepare("INSERT INTO vocabulary_items (lemma, lemma_key, meaning_en, source, status, created_at) VALUES ('Haus', 'haus', 'home', 'manual', 'learning', 'later')").run().lastInsertRowid,
    );
    db.prepare("INSERT INTO vocabulary_srs_state (item_id, repetitions, ease_factor, interval_days, next_due_at, updated_at) VALUES (?, 7, 2.5, 9, 'x', 'x')").run(stray);
    const answer = db.prepare("INSERT INTO vocabulary_answers (item_id, rating, answered_on, answered_at) VALUES (?, ?, 'd', 'later')");
    answer.run(stray, 'sort_of');
    answer.run(stray, 'didnt_know');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    runMigrations(db);
    expect(db.prepare("SELECT id, user_id, meaning_en FROM vocabulary_items WHERE lemma_key = 'haus'").all()).toEqual([{ id: 1, user_id: userId, meaning_en: 'house' }]);
    expect(db.prepare('SELECT item_id, repetitions FROM vocabulary_srs_state').all()).toEqual([{ item_id: 1, repetitions: 1 }]);
    expect(db.prepare('SELECT item_id, rating, user_id FROM vocabulary_answers ORDER BY id').all()).toEqual([
      { item_id: 1, rating: 'knew', user_id: userId },
      { item_id: 1, rating: 'sort_of', user_id: userId },
      { item_id: 1, rating: 'didnt_know', user_id: userId },
    ]);
    expect(db.pragma('foreign_key_check')).toEqual([]);
    // Review M2: the removed rows themselves are in the log.
    expect(warn.mock.calls.flat().join(' ')).toMatch(/"meaning_en":"home"/);
    expect(warn.mock.calls.flat().join(' ')).toMatch(/"repetitions":7/);
    const sql = schemaSql(db);
    runMigrations(db);
    expect(schemaSql(db)).toEqual(sql);
    expect(userIdColumn(db, 'vocabulary_items')).toMatchObject({ notnull: 1 });
  });

  it('moves a stray open session’s messages into the Owner’s open session of that mode', async () => {
    const { db, userId } = await ownerDb();
    const stray = Number(db.prepare("INSERT INTO freestyle_sessions (mode, level, started_at) VALUES ('conversation', 'B1', 'later')").run().lastInsertRowid);
    const message = db.prepare("INSERT INTO freestyle_messages (session_id, role, content, created_at) VALUES (?, 'user', ?, 'later')");
    message.run(stray, 'eins');
    message.run(stray, 'zwei');
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    runMigrations(db);
    expect(db.prepare('SELECT id, user_id FROM freestyle_sessions').all()).toEqual([{ id: 1, user_id: userId }]);
    expect(db.prepare('SELECT session_id, content FROM freestyle_messages ORDER BY id').all()).toEqual([
      { session_id: 1, content: 'hallo' },
      { session_id: 1, content: 'eins' },
      { session_id: 1, content: 'zwei' },
    ]);
    expect(db.pragma('foreign_key_check')).toEqual([]);
    runMigrations(db);
    expect(userIdColumn(db, 'freestyle_sessions')).toMatchObject({ notnull: 1 });
    expect(count(db, 'SELECT COUNT(*) AS n FROM freestyle_messages')).toBe(3);
  });

  it('starts despite an older broken link that the migration did not make (review M4), and says so', () => {
    const db = openSingleUserDb();
    db.pragma('foreign_keys = OFF');
    db.prepare("INSERT INTO vocabulary_answers (item_id, rating, answered_on, answered_at) VALUES (999, 'knew', 'd', 'old')").run();
    db.pragma('foreign_keys = ON');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(() => runMigrations(db)).not.toThrow();
    expect(userIdColumn(db, 'vocabulary_items')).toBeDefined();
    expect(warn.mock.calls.flat().join(' ')).toMatch(/older foreign key problem/);
  });
});

// Task 6: the placement tables lose their interim singleton id too, keeping their rows and NOT NULL.
describe("Task 6: the placement tables' interim singleton id", () => {
  it('is dropped from a Task 4 database', async () => {
    const db = new Database(':memory:');
    runMigrations(db);
    const withId = (table: string) => {
      const sql = (db.prepare('SELECT sql FROM sqlite_master WHERE name = ?').get(table) as { sql: string }).sql;
      expect(sql).not.toMatch(/\bid INTEGER/);
      db.exec(`DROP TABLE ${table}; ${sql.replace(/(user_id TEXT (?:NOT NULL )?PRIMARY KEY[^,]*,)/, '$1\n      id INTEGER UNIQUE CHECK (id = 1),')}`);
    };
    db.pragma('foreign_keys = OFF');
    withId('placement_session');
    withId('placement_best_result');
    db.pragma('foreign_keys = ON');
    const { id } = await createTestUser(db, { name: 'Anna' });
    db.prepare("INSERT INTO placement_session (user_id, id, started_at, next_position, score, mistakes, answers) VALUES (?, 1, 'now', 3, 2, 0, '[]')").run(id);
    db.prepare("INSERT INTO placement_best_result (user_id, id, score, max_score, placed_level, stop_reason, taken_at) VALUES (?, 1, 4, 5, 'B1', 'finished', 'now')").run(id);
    runMigrations(db);
    for (const table of ['placement_session', 'placement_best_result']) {
      const columns = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string; notnull: number }[];
      expect(columns.map((c) => c.name), table).not.toContain('id');
      expect(columns.find((c) => c.name === 'user_id'), table).toMatchObject({ notnull: 1 });
    }
    expect(db.prepare('SELECT user_id, next_position FROM placement_session').all()).toEqual([{ user_id: id, next_position: 3 }]);
    expect(db.prepare('SELECT user_id, placed_level FROM placement_best_result').all()).toEqual([{ user_id: id, placed_level: 'B1' }]);
    const after = schemaSql(db);
    runMigrations(db);
    expect(schemaSql(db)).toEqual(after);
  });
});
