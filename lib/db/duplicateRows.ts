import type Database from 'better-sqlite3';

// The NOT NULL step (B8, fix round 1 I1): a row still without a user repeats a per-user key its new user already
// holds, so it can't be given away and is removed. Foreign keys are OFF during migrations, so nothing cascades by
// itself: every row that references a removed row is first moved to the kept twin (so a learner's answers and
// messages survive), or, where the child's own key forbids that, handled as its declared ON DELETE would.

type Row = Record<string, unknown> & { _rowid: number };
type Reference = { child: string; from: string[]; to: string[]; onDelete: string };

const q = (name: string) => `"${name.replace(/"/g, '""')}"`;
const valueOf = (row: Row, column: string) => (column === 'rowid' ? row._rowid : row[column]);

function pkColumns(db: Database.Database, table: string): string[] {
  const info = db.prepare(`PRAGMA table_info(${q(table)})`).all() as { name: string; pk: number }[];
  const pk = info.filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk).map((c) => c.name);
  return pk.length > 0 ? pk : ['rowid'];
}

// Every foreign key, in any table, that points at `parent`.
export function referencesTo(db: Database.Database, parent: string): Reference[] {
  const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[]).map((t) => t.name);
  const out: Reference[] = [];
  for (const child of tables) {
    const keys = db.prepare(`PRAGMA foreign_key_list(${q(child)})`).all() as { id: number; table: string; from: string; to: string | null; on_delete: string }[];
    const byId = new Map<number, typeof keys>();
    for (const k of keys) if (k.table.toLowerCase() === parent.toLowerCase()) byId.set(k.id, [...(byId.get(k.id) ?? []), k]);
    for (const parts of byId.values()) {
      const to = parts.every((p) => p.to) ? parts.map((p) => p.to as string) : pkColumns(db, parent);
      out.push({ child, from: parts.map((p) => p.from), to, onDelete: parts[0].on_delete.toUpperCase() });
    }
  }
  return out;
}

// The user's row with the same value in one of the table's unique keys that include user_id.
function findTwin(db: Database.Database, table: string, row: Row, userId: string): Row | undefined {
  const indexes = db.prepare(`PRAGMA index_list(${q(table)})`).all() as { name: string; unique: number; partial: number }[];
  for (const index of indexes.filter((i) => i.unique && !i.partial)) {
    const cols = (db.prepare(`PRAGMA index_info(${q(index.name)})`).all() as { name: string }[]).map((c) => c.name);
    if (!cols.includes('user_id')) continue;
    const others = cols.filter((c) => c !== 'user_id');
    const where = ['user_id = ?', ...others.map((c) => `${q(c)} IS ?`)].join(' AND ');
    const twin = db.prepare(`SELECT rowid AS _rowid, * FROM ${q(table)} WHERE ${where}`).get(userId, ...others.map((c) => row[c])) as Row | undefined;
    if (twin) return twin;
  }
  return undefined;
}

// Removes one row. Its children move to `twin` where their own keys allow; the rest are set NULL or removed in turn,
// as the foreign key's ON DELETE says (NO ACTION / RESTRICT would refuse the delete; their rows are removed too, so
// no link is left broken). Returns every removed row, for the log.
function removeRow(db: Database.Database, table: string, row: Row, twin: Row | undefined, removed: Record<string, unknown[]>): void {
  for (const ref of referencesTo(db, table)) {
    const match = ref.from.map((f) => `${q(f)} IS ?`).join(' AND ');
    const deadValues = ref.to.map((c) => valueOf(row, c));
    if (twin) {
      const set = ref.from.map((f) => `${q(f)} = ?`).join(', ');
      db.prepare(`UPDATE OR IGNORE ${q(ref.child)} SET ${set} WHERE ${match}`).run(...ref.to.map((c) => valueOf(twin, c)), ...deadValues);
    }
    if (ref.onDelete === 'SET NULL') {
      db.prepare(`UPDATE ${q(ref.child)} SET ${ref.from.map((f) => `${q(f)} = NULL`).join(', ')} WHERE ${match}`).run(...deadValues);
      continue;
    }
    const children = db.prepare(`SELECT rowid AS _rowid, * FROM ${q(ref.child)} WHERE ${match}`).all(...deadValues) as Row[];
    for (const child of children) removeRow(db, ref.child, child, undefined, removed);
  }
  db.prepare(`DELETE FROM ${q(table)} WHERE rowid = ?`).run(row._rowid);
  const { _rowid: _ignored, ...data } = row;
  (removed[table] ??= []).push(data);
}

// Removes the rows of `tables` still without a user (each repeats a key `userId` holds). Returns what was removed.
export function removeDuplicateRows(db: Database.Database, userId: string, tables: readonly string[]): Record<string, unknown[]> {
  const removed: Record<string, unknown[]> = {};
  for (const table of tables) {
    const rows = db.prepare(`SELECT rowid AS _rowid, * FROM ${q(table)} WHERE user_id IS NULL`).all() as Row[];
    for (const row of rows) {
      // An earlier removal in this loop may already have taken the row (as a child of another removed row).
      if (!db.prepare(`SELECT 1 FROM ${q(table)} WHERE rowid = ?`).get(row._rowid)) continue;
      removeRow(db, table, row, findTwin(db, table, row, userId), removed);
    }
  }
  return removed;
}
