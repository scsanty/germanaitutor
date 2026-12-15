import type Database from 'better-sqlite3';
import { assignUnownedRows, PER_USER_TABLES, USER_ID_COLUMN } from './userScope';
import { removeDuplicateRows } from './duplicateRows';
import { REKEYED_TABLES, UNOWNED_ROW_INDEXES, unownedIndexSql, USER_SCOPE_INDEXES } from './userScopeSchema';

// Preflight B8: the per-user migration, in two stages. Both run inside runMigrations' transaction with foreign keys
// OFF (schema.ts), detect their own state, and do nothing on a second start.
// 1. migrateUserScope: every per-user table gets a nullable user_id; the tables whose key changes (B1) are rebuilt.
//    The single learner's rows keep user_id NULL until setupOwner gives them to the Owner (lib/auth/setup.ts).
// 2. enforceUserIdNotNull: once users exist, rows still without a user are given away, and every per-user table is
//    rebuilt with user_id NOT NULL.

const tableSql = (db: Database.Database, table: string) =>
  (db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?").get(table) as { sql: string } | undefined)?.sql;
const indexSql = (db: Database.Database, name: string) =>
  (db.prepare("SELECT sql FROM sqlite_master WHERE type = 'index' AND name = ?").get(name) as { sql: string } | undefined)?.sql;
const tableInfo = (db: Database.Database, table: string) =>
  db.prepare(`PRAGMA table_info(${table})`).all() as { name: string; type: string; pk: number; notnull: number }[];
const userIdNullable = (db: Database.Database, table: string) => tableInfo(db, table).find((c) => c.name === 'user_id')?.notnull === 0;

// Create-copy-drop-rename to `createSql`'s shape, as migrateTeilAttemptKindCheck and migrateSpeechClipRoles do:
// - the shared columns are copied with the rowid, so every id, and every link into the table, stays the same;
// - the AUTOINCREMENT high-water mark (sqlite_sequence) is carried over, so a deleted top id is never reused;
// - the table's own indexes are recreated from their saved SQL.
// Foreign keys must be OFF, or DROP TABLE would cascade into the child tables.
export function rebuildTable(db: Database.Database, table: string, createSql: string): void {
  if (db.pragma('foreign_keys', { simple: true }) !== 0) {
    throw new Error(`Cannot rebuild ${table} with foreign keys on; run migrations outside any transaction`);
  }
  const tmp = `${table}_rebuild`;
  const newSql = createSql.replace(/^\s*CREATE TABLE (?:IF NOT EXISTS )?("?)(\w+)\1/, `CREATE TABLE ${tmp}`);
  if (!newSql.startsWith(`CREATE TABLE ${tmp} `) && !newSql.startsWith(`CREATE TABLE ${tmp}(`)) {
    throw new Error(`Unexpected definition for ${table}; cannot rebuild it`);
  }
  const indexes = (db.prepare("SELECT sql FROM sqlite_master WHERE type = 'index' AND tbl_name = ? AND sql IS NOT NULL").all(table) as { sql: string }[]).map(
    (r) => r.sql,
  );
  db.exec(newSql);
  const oldColumns = new Set(tableInfo(db, table).map((c) => c.name));
  const newInfo = tableInfo(db, tmp);
  const shared = newInfo.filter((c) => oldColumns.has(c.name)).map((c) => `"${c.name}"`);
  const pk = newInfo.filter((c) => c.pk > 0);
  const rowidAlias = pk.length === 1 && pk[0].type.toUpperCase() === 'INTEGER';
  const list = (rowidAlias ? shared : ['rowid', ...shared]).join(', ');
  db.exec(`INSERT INTO ${tmp} (${list}) SELECT ${list} FROM ${table}`);
  if (/AUTOINCREMENT/i.test(newSql)) {
    db.exec(`
      INSERT INTO sqlite_sequence (name, seq) SELECT '${tmp}', 0 WHERE NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name = '${tmp}');
      UPDATE sqlite_sequence SET seq = MAX(seq, COALESCE((SELECT seq FROM sqlite_sequence WHERE name = '${table}'), 0)) WHERE name = '${tmp}';
    `);
  }
  db.exec(`DROP TABLE ${table}; ALTER TABLE ${tmp} RENAME TO ${table};`);
  for (const sql of indexes) db.exec(sql);
}

type FkProblem = { table: string; rowid: number; parent: string; fkid: number };
const fkProblems = (db: Database.Database) => db.pragma('foreign_key_check') as FkProblem[];
const fkKey = (p: FkProblem) => `${p.table}:${p.rowid}:${p.parent}:${p.fkid}`;

// B8: "run PRAGMA foreign_key_check after the rebuilds and throw on any violation". A rebuild that breaks a link is a
// migration bug, and throwing rolls the whole runMigrations transaction back, so the data stays exactly as before the
// start (nothing half-migrated) and the next start retries. Only problems the migration itself created are fatal
// (diffed against `before`): an older broken link is logged, as in migrateExerciseTypeCheck (S4), because throwing on
// it would stop the app from starting for good, which is B8's own "cost if wrong" (review M4).
function checkForeignKeys(db: Database.Database, before: FkProblem[]): void {
  const old = new Set(before.map(fkKey));
  const rows = fkProblems(db);
  const created = rows.filter((r) => !old.has(fkKey(r)));
  const older = rows.filter((r) => old.has(fkKey(r)));
  if (older.length > 0) console.warn(`Ignoring ${older.length} older foreign key problem(s): ${JSON.stringify(older)}`);
  if (created.length > 0) {
    console.error(`The per-user migration would break ${created.length} link(s); rolled back: ${JSON.stringify(created)}`);
    throw new Error(`Foreign key problems after the per-user migration: ${JSON.stringify(created)}`);
  }
}

export function migrateUserScope(db: Database.Database): void {
  for (const table of PER_USER_TABLES) {
    if (table in REKEYED_TABLES) continue;
    if (!tableInfo(db, table).some((c) => c.name === 'user_id')) db.exec(`ALTER TABLE ${table} ADD COLUMN ${USER_ID_COLUMN}`);
  }
  const toRebuild = Object.entries(REKEYED_TABLES).filter(([table]) => !tableSql(db, table)?.includes('user_id'));
  const before = toRebuild.length > 0 ? fkProblems(db) : [];
  for (const [table, ddl] of toRebuild) rebuildTable(db, table, ddl);
  for (const [name, sql] of Object.entries(USER_SCOPE_INDEXES)) {
    const current = indexSql(db, name);
    if (current !== undefined && !current.includes('user_id')) db.exec(`DROP INDEX ${name}`);
    db.exec(sql);
  }
  for (const [name, { table }] of Object.entries(UNOWNED_ROW_INDEXES)) {
    if (userIdNullable(db, table)) db.exec(unownedIndexSql(name));
  }
  if (toRebuild.length > 0) checkForeignKeys(db, before);
  for (const table of SINGLETON_ID_DROPPED) dropSingletonId(db, table);
}

// The per-user tables whose Task 4 interim singleton `id` (= 1) column is gone, because their service now addresses
// the row by user_id. A fresh install never has it; a database from Task 4 is rebuilt once without it (its current
// definition otherwise unchanged, NOT NULL included). An older single-user table never gets here with it: stage 1
// rebuilds that to REKEYED_TABLES, which has no `id`.
export const SINGLETON_ID_DROPPED = ['profile', 'placement_session', 'placement_best_result'] as const;
const SINGLETON_ID = /\s*\bid INTEGER UNIQUE CHECK \(id = 1\),/;

function dropSingletonId(db: Database.Database, table: string): void {
  if (!tableInfo(db, table).some((c) => c.name === 'id')) return;
  const sql = tableSql(db, table) ?? '';
  const without = sql.replace(SINGLETON_ID, '');
  if (without === sql) throw new Error(`Unexpected id column in ${table}; cannot drop it`);
  rebuildTable(db, table, without);
}

function earliestOwner(db: Database.Database): string {
  const owner = db
    .prepare(`SELECT u.id FROM "user" u JOIN user_roles r ON r.user_id = u.id AND r.role = 'owner' ORDER BY u.createdAt, u.id LIMIT 1`)
    .get() as { id: string } | undefined;
  return owner?.id ?? (db.prepare('SELECT id FROM "user" ORDER BY createdAt, id LIMIT 1').get() as { id: string }).id;
}

export function enforceUserIdNotNull(db: Database.Database): void {
  const pending = PER_USER_TABLES.filter((t) => userIdNullable(db, t));
  if (pending.length === 0 || !db.prepare('SELECT 1 FROM "user" LIMIT 1').get()) return;
  const before = fkProblems(db);
  const owner = earliestOwner(db);
  const { assigned, duplicates } = assignUnownedRows(db, owner, { strict: false });
  if (Object.keys(assigned).length > 0) {
    console.warn(`Gave rows without a user to their parent row's user, else the earliest Owner (${owner}): ${JSON.stringify(assigned)}`);
  }
  if (Object.keys(duplicates).length > 0) {
    // Review M2: the removed rows themselves are logged, so they can be restored by hand.
    const removed = removeDuplicateRows(db, owner, Object.keys(duplicates));
    console.warn(`Removed rows without a user that repeat a row their new user already has (children moved to the kept row): ${JSON.stringify(removed)}`);
  }
  for (const name of Object.keys(UNOWNED_ROW_INDEXES)) db.exec(`DROP INDEX IF EXISTS ${name}`);
  for (const table of pending) {
    const sql = tableSql(db, table) ?? '';
    const notNull = sql.replace(/\buser_id TEXT (?!NOT NULL)/, 'user_id TEXT NOT NULL ');
    if (notNull === sql) throw new Error(`Unexpected user_id definition in ${table}; cannot make it NOT NULL`);
    rebuildTable(db, table, notNull);
  }
  checkForeignKeys(db, before);
}
