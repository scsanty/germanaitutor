import { APIError } from 'better-auth/api';
import { hashPassword } from 'better-auth/crypto';
import { getDb } from '@/lib/db/client';
import { purgeUnverified, replaceUnverified } from '@/lib/services/accountService';
import { consumeInvite, findInvite, type Invite, type InviteStatus } from '@/lib/services/inviteService';
import { isEmailSetUp } from '@/lib/services/mailService';
import { isSignupOpen } from '@/lib/services/userAdminService';
import { getAuth } from './auth';
import { createPendingAccount, finishPendingAccount, issueFinishLink } from './pendingSignup';
import { SetupInputError, validateIdentity, validatePassword } from './setup';
import { runSignupGate, type SignupGate } from './signupGate';
import { clientIp, takeOpenSignup } from './signupLimits';

export type SignupError =
  | 'signup_closed' | 'invite_invalid' | 'invite_used' | 'invite_expired' | 'invite_email_mismatch' | 'email_taken' | 'failed';

type Field = 'email' | 'password' | 'name';
export type SignupResult =
  | { ok: true; status: 'signedIn'; cookies: string[] }
  | { ok: true; status: 'verify' }
  | { ok: false; error: 'invalid_input'; field: Field }
  | { ok: false; error: SignupError };

const VERIFY = { ok: true, status: 'verify' } as const;
const inviteError = (status: Exclude<InviteStatus, 'ok'>): SignupError => `invite_${status}`;
const invalid = (err: unknown) => {
  if (err instanceof SetupInputError) return { ok: false, error: 'invalid_input', field: err.field } as const;
  throw err;
};

// Account creation (spec: Accounts; preflight B9; Task 3 re-review N2). Two kinds:
//  - trusted email (an invite bound to the address, or any invite while SMTP is off, N6): the password is taken
//    now and the account is created verified through Better Auth inside a sign-up gate, then signed in;
//  - unproven email (open sign-up; an unbound invite while SMTP is on): NO password is taken. A pending account
//    without a credential gets a single-use link; opening it proves the mailbox and sets the password
//    (completePendingSignup). Whoever controls the mailbox is the only one who can ever set a password.
// Invites are consumed atomically before any account work (Review Focus 3); a failure afterwards leaves it used.
export async function signUp(
  input: { invite?: unknown; email: unknown; password?: unknown; name: unknown },
  headers: Headers,
): Promise<SignupResult> {
  let identity: { email: string; name: string };
  try {
    identity = validateIdentity(input);
  } catch (err) {
    return invalid(err);
  }
  const db = getDb();
  purgeUnverified(db); // lazily, besides the worker's tick (review I2)
  const token = typeof input.invite === 'string' ? input.invite.trim() : '';

  if (!token) {
    if (!isSignupOpen(db)) return { ok: false, error: 'signup_closed' };
    // Review I1: the hourly cap, the per-address cooldown and (Task 11) the per-IP cap; a hit gets the usual answer.
    if (!takeOpenSignup(identity.email, clientIp(headers))) return VERIFY;
    const id = createPendingAccount(db, { ...identity, roles: ['student'] });
    if (id) issueFinishLink(db, id, identity.email, { bypassCooldown: true }); // the sign-up cooldown already applied
    return VERIFY; // the same answer when a verified account holds the address
  }

  // Read first, so a wrong address or a bad password doesn't spend the invite; the UPDATE still decides.
  const found = findInvite(db, token);
  if (found.status !== 'ok') return { ok: false, error: inviteError(found.status) };
  if (found.invite!.email && found.invite!.email !== identity.email) return { ok: false, error: 'invite_email_mismatch' };
  const trusted = found.invite!.email !== null || !isEmailSetUp(db);
  let password = '';
  if (trusted) {
    try {
      password = validatePassword(input.password);
    } catch (err) {
      return invalid(err);
    }
  }
  const invite = consumeInvite(db, token);
  if (!invite) {
    const now = findInvite(db, token).status;
    return { ok: false, error: now === 'ok' ? 'invite_used' : inviteError(now) };
  }
  if (!trusted) {
    const id = createPendingAccount(db, { ...identity, roles: invite.roles, inviteId: invite.id });
    // An invite is one Owner-issued token: a recent squatter's mail must not swallow the invitee's link.
    if (id) issueFinishLink(db, id, identity.email, { bypassCooldown: true });
    return VERIFY;
  }
  return createTrusted(identity, password, invite, headers);
}

async function createTrusted(identity: { email: string; name: string }, password: string, invite: Invite, headers: Headers): Promise<SignupResult> {
  replaceUnverified(getDb(), identity.email); // the address is trusted: a pending squatter's account goes
  const gate: SignupGate = { email: identity.email, mode: 'invite', inviteId: invite.id, roles: invite.roles, verified: true };
  try {
    await runSignupGate(gate, () => getAuth().api.signUpEmail({ body: { ...identity, password }, headers }));
  } catch (err) {
    if (err instanceof APIError) return { ok: false, error: 'failed' };
    throw err;
  }
  // Better Auth answers an existing (verified) address with a look-alike success; the gate tells the truth.
  if (!gate.createdUserId) return { ok: false, error: 'email_taken' };
  const signIn = await getAuth().api.signInEmail({ body: { email: identity.email, password }, headers, asResponse: true });
  return signIn.ok ? { ok: true, status: 'signedIn', cookies: signIn.headers.getSetCookie() } : { ok: false, error: 'failed' };
}

export type FinishResult =
  | { ok: true; status: 'signedIn'; cookies: string[] }
  | { ok: true; status: 'done' }
  | { ok: false; error: 'invalid_input'; field: Field }
  | { ok: false; error: 'link_invalid' };

// The finish link (re-review N2): proves the mailbox and sets the password in one step, then signs in.
export async function completePendingSignup(input: { token: unknown; password: unknown }, headers: Headers): Promise<FinishResult> {
  let password: string;
  try {
    password = validatePassword(input.password);
  } catch (err) {
    return invalid(err);
  }
  const token = typeof input.token === 'string' ? input.token.trim() : '';
  const hash = await hashPassword(password); // before the transaction: nothing awaits inside it
  const user = finishPendingAccount(getDb(), token, hash);
  if (!user) return { ok: false, error: 'link_invalid' };
  const signIn = await getAuth().api.signInEmail({ body: { email: user.email, password }, headers, asResponse: true });
  // A disabled account gets its password but no session; it signs in once the Owner enables it.
  return signIn.ok ? { ok: true, status: 'signedIn', cookies: signIn.headers.getSetCookie() } : { ok: true, status: 'done' };
}
