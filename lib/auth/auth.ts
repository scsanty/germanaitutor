import Database from 'better-sqlite3';
import { randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { nextCookies } from 'better-auth/next-js';
import { magicLink } from 'better-auth/plugins';
import { passkey } from '@better-auth/passkey';
import { dataDir, getDb, getDbPath, onCloseDb } from '@/lib/db/client';
import { appUrl, isProduction } from './appUrl';
import { assertEmailSetUp, sendSignInLinkEmail } from './authEmail';
import { googleCredentials } from './providers';
import { claimSignupGate, currentSignupGate, finishSignup } from './signupGate';
import { issueFinishLink } from './pendingSignup';
import { isDisabled, isSignupOpen } from '@/lib/services/userAdminService';
import { MAX_NAME_LENGTH, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from './rules';
import { AUTH_IP_OPTIONS } from './clientIp';

export { appUrl } from './appUrl';

// S2: production takes BETTER_AUTH_SECRET from the environment and refuses to start without it (on first use,
// never at import, so `next build` works). Development creates auth.key in the data folder once, like master.key.
export const MIN_SECRET_LENGTH = 32;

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

// S3: the app URL plus any extra origins (e.g. the ts.net name next to localhost in development).
function trustedOrigins(): string[] {
  const extra = (process.env.TRUSTED_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean);
  return [appUrl(), ...extra];
}

type Hooked = { context: { internalAdapter: { findUserById(id: string): Promise<{ emailVerified: boolean } | null> } } };

function createAuth(connection: Database.Database, secret: string, baseURL: string) {
  const google = googleCredentials();
  return betterAuth({
    appName: 'NaDoch!',
    database: connection,
    secret,
    baseURL,
    trustedOrigins: trustedOrigins(),
    telemetry: { enabled: false },
    // Task 11: the limiter (and session.ipAddress) keys on the rightmost X-Forwarded-For entry, the one Tailscale
    // Serve writes, never a client-chosen leftmost one or X-Real-IP & co. (lib/auth/clientIp.ts).
    advanced: { ipAddress: AUTH_IP_OPTIONS },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      maxPasswordLength: MAX_PASSWORD_LENGTH,
      // Spec:44, M-5: a password sign-in needs a verified email. The setup Owner is created verified; invite
      // sign-ups are created verified when the invite named the email or SMTP is off (N6, B9).
      requireEmailVerification: true,
      // Sign-up is on, but only /api/signup can reach it (B9): the before hook below refuses /sign-up/email outside
      // a sign-up gate, and user.create.before refuses every other creation.
    },
    emailVerification: {
      // Re-review N2: Better Auth's own verification link (verify, then sign in to the password set at sign-up) is
      // never used. Resend mails our finish link instead, which proves the mailbox and sets the password in one step
      // (lib/auth/pendingSignup.ts), subject to the mail limits; the answer is the same either way. An account
      // created verified (N6, bound invites) needs no link.
      sendVerificationEmail: async ({ user }) => {
        if (!user.emailVerified) issueFinishLink(getDb(), user.id, user.email);
      },
      sendOnSignUp: true,
      autoSignInAfterVerification: false,
      expiresIn: 60 * 60 * 24,
    },
    // N2: Google only when both env values are set. Link-only (B9, N7): it signs in to an existing account
    // with the same email and never creates one.
    socialProviders: google ? { google: { ...google, disableImplicitSignUp: true, disableSignUp: true } } : {},
    // No trustedProviders: a trusted provider skips Google's own email_verified check, so an unverified Google
    // address matching the Owner would link and sign in as them (review I1).
    account: { accountLinking: { enabled: true, requireLocalEmailVerified: true } },
    // Resend refuses while email isn't set up, before any lookup, so the answer is the same for every address
    // (Better Auth would otherwise fail only for an existing unverified one).
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === '/send-verification-email') assertEmailSetUp();
        // Re-review N2: no Better Auth verification link is ever mailed; one made earlier must not verify an account
        // whose password was chosen before the email was proven.
        if (ctx.path === '/verify-email') throw ctx.redirect('/verify-email?error=INVALID_TOKEN');
        // Only /api/signup (lib/auth/signup.ts) opens a gate; a direct POST to Better Auth's endpoint is refused.
        if (ctx.path === '/sign-up/email' && !currentSignupGate())
          throw new APIError('FORBIDDEN', { code: 'SIGNUP_CLOSED', message: 'Sign-up needs an invite' });
      }),
    },
    // S17: no cookie cache, so a revoked session ends at once.
    session: { cookieCache: { enabled: false } },
    databaseHooks: {
      // B9, N7: a user is created only inside a sign-up gate (a consumed invite, or open sign-up while it is on),
      // for the gated address, once. Google, magic links and passkeys never create accounts; /setup inserts the
      // Owner directly.
      user: {
        create: {
          before: async (user) => {
            const gate = claimSignupGate(user.email, () => isSignupOpen(getDb()));
            if (!gate) return false;
            return { data: { ...user, emailVerified: gate.verified } };
          },
          after: async (user) => finishSignup(getDb(), user.id),
        },
        // Final review m7: Better Auth's own /update-user takes any name. Hold it to the app's rule (trimmed,
        // 1 to MAX_NAME_LENGTH characters): a member's request with a bad name is refused; any other update
        // (a provider's profile data) is trimmed and capped instead, so a sign-in never fails over a name.
        update: {
          before: async (user, ctx) => {
            if (!('name' in user) || user.name === undefined) return;
            const name = typeof user.name === 'string' ? user.name.trim() : '';
            const fromMember = (ctx as { path?: string } | null | undefined)?.path === '/update-user';
            if (fromMember && (!name || name.length > MAX_NAME_LENGTH))
              throw new APIError('BAD_REQUEST', { code: 'INVALID_NAME', message: `Enter a name of 1 to ${MAX_NAME_LENGTH} characters` });
            const { name: _dropped, ...rest } = user;
            return { data: name ? { ...rest, name: name.slice(0, MAX_NAME_LENGTH) } : rest };
          },
        },
      },
      // No session for an unverified email, whatever the method (password, passkey, Google, a future sign-up),
      // so verification can't be bypassed. Verify-email and magic links mark the user verified before this runs.
      session: {
        create: {
          before: async (session, ctx) => {
            // S17: a disabled user gets no session, whatever the method. Thrown (not `false`) so sign-in can say so;
            // Better Auth checks the password first, so only someone who knows it learns the account is disabled.
            if (isDisabled(getDb(), session.userId))
              throw new APIError('FORBIDDEN', { code: 'ACCOUNT_DISABLED', message: 'This account is disabled' });
            const user = await (ctx as unknown as Hooked | null)?.context.internalAdapter.findUserById(session.userId);
            const verified = user ? user.emailVerified : isVerifiedUser(session.userId);
            if (!verified) return false;
          },
        },
      },
    },
    plugins: [
      magicLink({
        disableSignUp: true, // N7: link-only for existing accounts
        storeToken: 'hashed',
        expiresIn: 5 * 60,
        sendMagicLink: async ({ email, url }) => {
          assertEmailSetUp(); // first, so the answer never depends on whether the address has an account
          // Nothing goes to an unknown address (no mail to strangers) or an unverified one (Better Auth would
          // delete its password to verify it; the verification email is the way there). The answer is the same.
          if (!isVerifiedEmail(email)) return;
          await sendSignInLinkEmail(email, url);
        },
      }),
      passkey({ rpID: new URL(baseURL).hostname, rpName: 'NaDoch!', origin: new URL(baseURL).origin }),
      nextCookies(),
    ],
  });
}

// Outside an endpoint (no context), read the flag from the app's handle on the same file.
function isVerifiedUser(userId: string): boolean {
  const row = getDb().prepare('SELECT emailVerified FROM "user" WHERE id = ?').get(userId) as { emailVerified: number } | undefined;
  return row?.emailVerified === 1;
}

function isVerifiedEmail(email: string): boolean {
  const row = getDb().prepare('SELECT emailVerified FROM "user" WHERE email = ?').get(email.trim().toLowerCase()) as { emailVerified: number } | undefined;
  return row?.emailVerified === 1;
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
