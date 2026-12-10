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

let singleton: Database.Database | null = null;

export function getDb(): Database.Database {
  if (process.env.NEXT_PHASE === 'phase-production-build') {
    throw new Error('getDb() must not be called during `next build`: the database is opened at request time only');
  }
  if (!singleton) {
    singleton = createDbClient(getDbPath());
  }
  return singleton;
}

// Other connections to the same file (Better Auth's, lib/auth/auth.ts) register here, so closing the app handle
// before a reset or a backup import closes them too: an open WAL connection would keep the old file, or replay
// stale -wal frames over the restored one.
const closeHooks = new Set<() => void>();

export function onCloseDb(hook: () => void): void {
  closeHooks.add(hook);
}

export function closeDb(): void {
  for (const hook of closeHooks) hook();
  singleton?.close();
  singleton = null;
}
