import type Database from 'better-sqlite3';
import { randomBytes } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import { getDb } from '@/lib/db/client';
import { assignUnownedRows } from '@/lib/db/userScope';
import { ROLES } from './roles';
import { isEmail, MAX_NAME_LENGTH, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from './rules';

export class SetupDoneError extends Error {
  constructor() {
    super('Setup is already done');
    this.name = 'SetupDoneError';
  }
}

export class SetupInputError extends Error {
  constructor(readonly field: 'email' | 'password' | 'name', message: string) {
    super(message);
    this.name = 'SetupInputError';
  }
}

export function isSetupDone(db: Database.Database = getDb()): boolean {
  return db.prepare('SELECT 1 FROM "user" LIMIT 1').get() !== undefined;
}

// Shared with sign-up (lib/auth/signup.ts), which takes the password separately when the email isn't proven yet.
export function validateIdentity({ email, name }: { email: unknown; name: unknown }) {
  const address = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const displayName = typeof name === 'string' ? name.trim() : '';
  if (!isEmail(address)) throw new SetupInputError('email', 'Enter a valid email address');
  if (!displayName || displayName.length > MAX_NAME_LENGTH) throw new SetupInputError('name', 'Enter a name');
  return { email: address, name: displayName };
}

export function validatePassword(password: unknown): string {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH)
    throw new SetupInputError('password', `The password needs ${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_LENGTH} characters`);
  return password;
}

export function validateAccountInput({ email, password, name }: { email: unknown; password: unknown; name: unknown }) {
  const identity = validateIdentity({ email, name });
  return { ...identity, password: validatePassword(password) };
}

// B7: the first-run Owner. The password is hashed first (the only await); then every insert happens in one
// synchronous BEGIN IMMEDIATE transaction that re-checks that no user exists, so of two concurrent setups exactly
// one creates the Owner, and a failure anywhere rolls the Owner back too. Nothing awaits inside the transaction.
// The caller signs the Owner in afterwards (app/api/setup/route.ts).
export async function setupOwner(input: { email: unknown; password: unknown; name: unknown }, db: Database.Database = getDb()): Promise<{ userId: string; email: string }> {
  const { email, password, name } = validateAccountInput(input);
  if (isSetupDone(db)) throw new SetupDoneError();
  const hash = await hashPassword(password);
  const userId = randomBytes(16).toString('hex');
  const now = new Date().toISOString();
  db.transaction(() => {
    if (isSetupDone(db)) throw new SetupDoneError();
    db.prepare('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 1, ?, ?)').run(userId, name, email, now, now);
    db.prepare(`INSERT INTO account (id, accountId, providerId, userId, password, createdAt, updatedAt) VALUES (?, ?, 'credential', ?, ?, ?, ?)`).run(
      randomBytes(16).toString('hex'), userId, userId, hash, now, now,
    );
    const addRole = db.prepare('INSERT INTO user_roles (user_id, role) VALUES (?, ?)');
    for (const role of ROLES) addRole.run(userId, role);
    // B7/B8: the single learner's data from before Accounts becomes the Owner's, in this same transaction, so a
    // failure leaves neither an Owner nor half-assigned data. strict: a row that can't be given fails the setup.
    assignUnownedRows(db, userId, { strict: true });
  }).immediate();
  return { userId, email };
}
