import Database from 'better-sqlite3';
import { randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { betterAuth } from 'better-auth';
import { nextCookies } from 'better-auth/next-js';
import { dataDir, getDb, getDbPath } from '@/lib/db/client';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from './rules';

// S2: production takes BETTER_AUTH_SECRET from the environment and refuses to start without it (on first use,
// never at import, so `next build` works). Development creates auth.key in the data folder once, like master.key.
function authSecret(): string {
  const fromEnv = process.env.BETTER_AUTH_SECRET?.trim();
  if (fromEnv) return fromEnv;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('BETTER_AUTH_SECRET must be set in production (generate one with `openssl rand -base64 32`)');
  }
  const path = join(dataDir(), 'auth.key');
  mkdirSync(dataDir(), { recursive: true });
  if (existsSync(path)) return readFileSync(path, 'utf8').trim();
  const secret = randomBytes(32).toString('hex');
  writeFileSync(path, secret, { mode: 0o600 });
  chmodSync(path, 0o600);
  return secret;
}

export function appUrl(): string {
  return process.env.APP_URL ?? 'http://localhost:3000';
}

// S3: the app URL plus any extra origins (e.g. the ts.net name next to localhost in development).
function trustedOrigins(): string[] {
  const extra = (process.env.TRUSTED_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean);
  return [appUrl(), ...extra];
}

function createAuth(connection: Database.Database, secret: string) {
  return betterAuth({
    appName: 'NaDoch!',
    database: connection,
    secret,
    baseURL: appUrl(),
    trustedOrigins: trustedOrigins(),
    telemetry: { enabled: false },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      maxPasswordLength: MAX_PASSWORD_LENGTH,
      // Invite-only: no open sign-up endpoint. The Owner is created by /setup (lib/auth/setup.ts); Task 3's
      // invite flow replaces this with its own gate.
      disableSignUp: true,
    },
    // S17: no cookie cache, so a revoked session ends at once.
    session: { cookieCache: { enabled: false } },
    // Task 3 adds the invite and disabled-user hooks here. Until then nothing may create a user through
    // Better Auth (Google, magic link and passkeys come later): /setup inserts the Owner directly.
    databaseHooks: {
      user: { create: { before: async () => false } },
    },
    plugins: [nextCookies()],
  });
}

export type Auth = ReturnType<typeof createAuth>;

let cached: { path: string; auth: Auth; connection: Database.Database } | null = null;

// B6: lazy, never at import, and memoized on the database path, so tests that switch GAIT_DATA_DIR get a fresh
// instance. Better Auth gets its own connection to the same file: its adapter awaits between statements, so
// sharing the app's handle would let other requests' writes join its transactions (and break db.transaction()).
export function getAuth(): Auth {
  const path = getDbPath();
  if (cached?.path === path) return cached.auth;
  if (path === ':memory:') throw new Error('Accounts need a database file: Better Auth opens its own connection');
  const secret = authSecret();
  getDb(); // runs the app migrations, which create Better Auth's tables (lib/db/authSchema.ts)
  resetAuthForTests();
  const connection = new Database(path);
  connection.pragma('journal_mode = WAL');
  connection.pragma('foreign_keys = ON');
  connection.pragma('busy_timeout = 5000');
  cached = { path, auth: createAuth(connection, secret), connection };
  return cached.auth;
}

// Closes Better Auth's connection; the next getAuth() opens a new one. Tests call it next to closeDb().
export function resetAuthForTests(): void {
  cached?.connection.close();
  cached = null;
}
