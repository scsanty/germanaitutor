import type Database from 'better-sqlite3';

// Better Auth's tables, created synchronously with the app's own (preflight B6), so getDb() stays sync and
// `next build` never runs Better Auth's async migrator. Generated once from better-auth@1.7.28 (with the passkey
// plugin) through getMigrations(...).compileMigrations(); every child table cascades from "user".
// lib/auth/auth.test.ts runs Better Auth's own getMigrations against this and expects nothing to create or add:
// after a better-auth upgrade, a failure there means this DDL needs the new columns.
// Columns are camelCase as Better Auth expects; dates are ISO strings and booleans 0/1 (its SQLite adapter).
export function createAuthTables(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS "user" (
      "id" TEXT NOT NULL PRIMARY KEY, "name" TEXT NOT NULL, "email" TEXT NOT NULL UNIQUE,
      "emailVerified" INTEGER NOT NULL, "image" TEXT, "createdAt" DATE NOT NULL, "updatedAt" DATE NOT NULL
    );
    CREATE TABLE IF NOT EXISTS "session" (
      "id" TEXT NOT NULL PRIMARY KEY, "expiresAt" DATE NOT NULL, "token" TEXT NOT NULL UNIQUE,
      "createdAt" DATE NOT NULL, "updatedAt" DATE NOT NULL, "ipAddress" TEXT, "userAgent" TEXT,
      "userId" TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS "account" (
      "id" TEXT NOT NULL PRIMARY KEY, "accountId" TEXT NOT NULL, "providerId" TEXT NOT NULL,
      "userId" TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
      "accessToken" TEXT, "refreshToken" TEXT, "idToken" TEXT, "accessTokenExpiresAt" DATE, "refreshTokenExpiresAt" DATE,
      "scope" TEXT, "password" TEXT, "createdAt" DATE NOT NULL, "updatedAt" DATE NOT NULL
    );
    CREATE TABLE IF NOT EXISTS "verification" (
      "id" TEXT NOT NULL PRIMARY KEY, "identifier" TEXT NOT NULL, "value" TEXT NOT NULL,
      "expiresAt" DATE NOT NULL, "createdAt" DATE NOT NULL, "updatedAt" DATE NOT NULL
    );
    CREATE TABLE IF NOT EXISTS "passkey" (
      "id" TEXT NOT NULL PRIMARY KEY, "name" TEXT, "publicKey" TEXT NOT NULL,
      "userId" TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
      "credentialID" TEXT NOT NULL, "counter" INTEGER NOT NULL, "deviceType" TEXT NOT NULL, "backedUp" INTEGER NOT NULL,
      "transports" TEXT, "createdAt" DATE, "aaguid" TEXT
    );
    CREATE INDEX IF NOT EXISTS "session_userId_idx" ON "session" ("userId");
    CREATE INDEX IF NOT EXISTS "account_userId_idx" ON "account" ("userId");
    CREATE INDEX IF NOT EXISTS "verification_identifier_idx" ON "verification" ("identifier");
    CREATE INDEX IF NOT EXISTS "passkey_userId_idx" ON "passkey" ("userId");
    CREATE INDEX IF NOT EXISTS "passkey_credentialID_idx" ON "passkey" ("credentialID");

    -- The app's roles per user (preflight I9). Several rows per user; the Owner has all three.
    CREATE TABLE IF NOT EXISTS user_roles (
      user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('owner', 'content_admin', 'student')),
      PRIMARY KEY (user_id, role)
    );

    -- Invites (spec: Accounts; plan 8 Task 3). Only the SHA-256 of the token is stored. roles is a JSON array that
    -- always includes 'student'. email, when set, binds the invite to that address. used_at is set by one atomic
    -- UPDATE before the account is created (preflight B9), so a token works once.
    CREATE TABLE IF NOT EXISTS invites (
      id TEXT NOT NULL PRIMARY KEY,
      token_hash TEXT NOT NULL UNIQUE,
      email TEXT,
      roles TEXT NOT NULL,
      created_by TEXT REFERENCES "user"(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      used_by TEXT REFERENCES "user"(id) ON DELETE SET NULL
    );

    -- Sign-ups whose email isn't proven yet (open sign-up; an unbound invite while SMTP is on) have no password.
    -- The emailed link carries one of these single-use tokens (SHA-256 stored); it proves the mailbox and sets the
    -- password in one step (lib/auth/pendingSignup.ts; Task 3 re-review N2).
    CREATE TABLE IF NOT EXISTS pending_signups (
      token_hash TEXT NOT NULL PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL
    );

    -- A row means the user is disabled: no new sessions, and getCurrentUser() treats them as signed out (S17).
    CREATE TABLE IF NOT EXISTS user_status (
      user_id TEXT NOT NULL PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
      disabled_at TEXT NOT NULL
    );
  `);
}
