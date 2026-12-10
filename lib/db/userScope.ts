import type Database from 'better-sqlite3';

// Preflight B1: the one list of per-user tables. The setup assignment, the NOT NULL step, the personal export, the
// account deletion and the isolation test all use it. freestyle_messages is not on it: it is scoped through its
// session (spec:74).
export const PER_USER_TABLES = [
  'profile',
  'provider_connections',
  'provider_usage',
  'memory_store',
  'lesson_attempts',
  'lesson_completions',
  'exercise_srs_state',
  'lesson_chat_messages',
  'milestone_testouts',
  'placement_session',
  'placement_best_result',
  'practice_seen',
  'freestyle_sessions',
  'vocabulary_items',
  'vocabulary_srs_state',
  'vocabulary_answers',
  'teil_seen',
  'teil_attempts',
  'exam_sittings',
  'level_clearances',
  'certificates',
  'speech_clips',
  'error_log',
] as const;

export type PerUserTable = (typeof PER_USER_TABLES)[number];

// The column as every per-user table declares it. Nullable until the NOT NULL step (B8); deleting the user deletes
// the row. The text is matched by enforceUserIdNotNull, so keep it identical everywhere.
export const USER_ID_COLUMN = 'user_id TEXT REFERENCES "user"(id) ON DELETE CASCADE';

// B8: child tables take their user from the parent row first.
const PARENTS: { child: PerUserTable; parent: PerUserTable; key: string }[] = [
  { child: 'provider_usage', parent: 'provider_connections', key: 'connection_id' },
  { child: 'vocabulary_srs_state', parent: 'vocabulary_items', key: 'item_id' },
  { child: 'vocabulary_answers', parent: 'vocabulary_items', key: 'item_id' },
];

// Gives every row without a user to `userId`, child rows to their parent row's user first. Returns the rows given,
// per table. `strict` (setup): a row that can't be given (a per-user key already taken) throws, so the caller's
// transaction rolls back. Not strict (the NOT NULL step): such a row duplicates one the user already has; it is
// skipped and reported in `duplicates` for the caller to delete.
export function assignUnownedRows(
  db: Database.Database,
  userId: string,
  { strict }: { strict: boolean },
): { assigned: Record<string, number>; duplicates: Record<string, number> } {
  const assigned: Record<string, number> = {};
  const duplicates: Record<string, number> = {};
  const add = (into: Record<string, number>, table: string, n: number) => {
    if (n > 0) into[table] = (into[table] ?? 0) + n;
  };
  const or = strict ? '' : 'OR IGNORE ';
  for (const { child, parent, key } of PARENTS) {
    const fromParent = `(SELECT p.user_id FROM ${parent} p WHERE p.id = ${child}.${key})`;
    add(assigned, child, db.prepare(`UPDATE ${or}${child} SET user_id = ${fromParent} WHERE user_id IS NULL AND ${fromParent} IS NOT NULL`).run().changes);
  }
  for (const table of PER_USER_TABLES) {
    add(assigned, table, db.prepare(`UPDATE ${or}${table} SET user_id = ? WHERE user_id IS NULL`).run(userId).changes);
    if (!strict) add(duplicates, table, (db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id IS NULL`).get() as { n: number }).n);
  }
  return { assigned, duplicates };
}
