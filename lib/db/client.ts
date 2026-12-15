import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { runMigrations } from './schema';

// The app's data folder: the database (unless GAIT_DB_PATH points elsewhere) and the audio cache.
// One helper, so the audio store and the backup routes can't disagree about where files live.
export function dataDir(): string {
  return process.env.GAIT_DATA_DIR ?? join(homedir(), '.germanaitutor');
}

export function getDbPath(): string {
  return process.env.GAIT_DB_PATH ?? join(dataDir(), 'app.db');
}

export function createDbClient(path: string): Database.Database {
  if (path !== ':memory:') {
    mkdirSync(dirname(path), { recursive: true });
  }
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  runMigrations(db);
  return db;
}

// Process-wide state. Next bundles this module more than once (route handlers, server-rendered pages and
// instrumentation each get a copy), so module-level variables would give each copy its own handle, and a
// closeDb() from a route (reset, backup import) would leave the pages on the old, deleted file. Every copy reads
// the same store on globalThis instead.
type DbStore = { db: Database.Database | null; closeHooks: Map<string, () => void> };
const STORE_KEY = Symbol.for('nadoch.db');

function store(): DbStore {
  const g = globalThis as typeof globalThis & { [STORE_KEY]?: DbStore };
  return (g[STORE_KEY] ??= { db: null, closeHooks: new Map() });
}

export function getDb(): Database.Database {
  if (process.env.NEXT_PHASE === 'phase-production-build') {
    throw new Error('getDb() must not be called during `next build`: the database is opened at request time only');
  }
  const s = store();
  if (!s.db) {
    s.db = createDbClient(getDbPath());
  }
  return s.db;
}

// Other connections to the same file (Better Auth's, lib/auth/auth.ts) register here, so closing the app handle
// before a reset or a backup import closes them too: an open WAL connection would keep the old file, or replay
// stale -wal frames over the restored one. Hooks are named, so each bundle copy registering one counts once.
export function onCloseDb(name: string, hook: () => void): void {
  store().closeHooks.set(name, hook);
}

export function closeDb(): void {
  const s = store();
  for (const hook of s.closeHooks.values()) hook();
  s.db?.close();
  s.db = null;
}
