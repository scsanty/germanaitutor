import Database from 'better-sqlite3';
import { randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { betterAuth } from 'better-auth';
import { nextCookies } from 'better-auth/next-js';
import { dataDir, getDb, getDbPath, onCloseDb } from '@/lib/db/client';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from './rules';

// S2: production takes BETTER_AUTH_SECRET from the environment and refuses to start without it (on first use,
// never at import, so `next build` works). Development creates auth.key in the data folder once, like master.key.
export const MIN_SECRET_LENGTH = 32;
const isProduction = () => process.env.NODE_ENV === 'production';

function authSecret(): string {
  const fromEnv = process.env.BETTER_AUTH_SECRET?.trim();
  if (isProduction()) {
    if (!fromEnv) throw new Error('BETTER_AUTH_SECRET must be set in production (generate one with `openssl rand -base64 32`)');
    if (fromEnv.length < MIN_SECRET_LENGTH) throw new Error(`BETTER_AUTH_SECRET must be at least ${MIN_SECRET_LENGTH} characters`);
    return fromEnv;
  }
  if (fromEnv) return fromEnv;
  const path = join(dataDir(), 'auth.key');
  mkdirSync(dataDir(), { recursive: true });
  if (existsSync(path)) {
    chmodSync(path, 0o600); // tighten a key file someone made group- or world-readable
    const stored = readFileSync(path, 'utf8').trim();
    if (stored.length < MIN_SECRET_LENGTH) throw new Error(`${path} is too short: delete it and a new one is created (everyone is signed out)`);
    return stored;
  }
  const secret = randomBytes(32).toString('hex');
  writeFileSync(path, secret, { mode: 0o600 });
  chmodSync(path, 0o600);
  return secret;
}

// Production needs an https APP_URL: Better Auth marks cookies Secure only for an https base URL, and the URL is
// the trusted origin. Development falls back to localhost.
export function appUrl(): string {
  const url = process.env.APP_URL?.trim();
  if (isProduction()) {
    if (!url || !url.startsWith('https://')) throw new Error('APP_URL must be set to the https address of the app in production');
    return url;
  }
  return url || 'http://localhost:3000';
}

// S3: the app URL plus any extra origins (e.g. the ts.net name next to localhost in development).
function trustedOrigins(): string[] {
  const extra = (process.env.TRUSTED_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean);
  return [appUrl(), ...extra];
}

function createAuth(connection: Database.Database, secret: string, baseURL: string) {
  return betterAuth({
    appName: 'NaDoch!',
    database: connection,
    secret,
    baseURL,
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

type AuthCache = { path: string; appDb: Database.Database; auth: Auth; connection: Database.Database };
// Process-wide, like the app handle (lib/db/client.ts): every bundle copy of this module shares one instance and
// one connection, so closeDb() from any copy closes it for all.
const CACHE_KEY = Symbol.for('nadoch.auth');
const authStore = () => {
  const g = globalThis as typeof globalThis & { [CACHE_KEY]?: { cached: AuthCache | null } };
  return (g[CACHE_KEY] ??= { cached: null });
};

// B6: lazy, never at import, and memoized on the database path and the app's handle. closeDb() (a reset, a
// backup import, a test switching GAIT_DATA_DIR) closes this connection too (onCloseDb), so the next call opens
// the new file. Better Auth gets its own connection to the same file: its adapter awaits between statements, so
// sharing the app's handle would let other requests' writes join its transactions (and break db.transaction()).
export function getAuth(): Auth {
  const path = getDbPath();
  if (path === ':memory:') throw new Error('Accounts need a database file: Better Auth opens its own connection');
  const appDb = getDb(); // runs the app migrations, which create Better Auth's tables (lib/db/authSchema.ts)
  const store = authStore();
  const cached = store.cached;
  if (cached?.path === path && cached.appDb === appDb) return cached.auth;
  closeAuth();
  const secret = authSecret();
  const baseURL = appUrl();
  const connection = new Database(path);
  connection.pragma('journal_mode = WAL');
  connection.pragma('foreign_keys = ON');
  connection.pragma('busy_timeout = 5000');
  store.cached = { path, appDb, auth: createAuth(connection, secret, baseURL), connection };
  return store.cached.auth;
}

// Closes Better Auth's connection and drops the instance; the next getAuth() opens a new one.
export function closeAuth(): void {
  const store = authStore();
  store.cached?.connection.close();
  store.cached = null;
}

onCloseDb('auth', closeAuth);
