import { APIError } from 'better-auth/api';
import { getDb } from '@/lib/db/client';
import { purgeUnverified, replaceUnverified } from '@/lib/services/accountService';
import { consumeInvite, findInvite, type InviteStatus } from '@/lib/services/inviteService';
import { isEmailSetUp } from '@/lib/services/mailService';
import { isSignupOpen } from '@/lib/services/userAdminService';
import { getAuth } from './auth';
import { SetupInputError, validateAccountInput } from './setup';
import { runSignupGate, type SignupGate } from './signupGate';
import { clientIp, takeOpenSignup } from './signupLimits';

export type SignupError =
  | 'signup_closed' | 'invite_invalid' | 'invite_used' | 'invite_expired' | 'invite_email_mismatch' | 'email_taken' | 'failed';

export type SignupResult =
  | { ok: true; status: 'signedIn'; cookies: string[] }
  | { ok: true; status: 'verify' }
  | { ok: false; error: 'invalid_input'; field: 'email' | 'password' | 'name' }
  | { ok: false; error: SignupError };

const inviteError = (status: Exclude<InviteStatus, 'ok'>): SignupError => `invite_${status}`;

// Account creation (spec: Accounts; preflight B9). The only way to create a user apart from /setup:
//  1. an invite is consumed atomically (consumeInvite), before the account exists, so a token works once even if
//     the first account never verifies (Review Focus 3);
//  2. signUpEmail runs inside a sign-up gate, the only context in which Better Auth's hooks create a user;
//  3. the hooks set the roles and the invite's used_by (lib/auth/signupGate.ts).
// A failure after step 1 leaves the invite used; the Owner sends a new one (B9).
export async function signUp(
  input: { invite?: unknown; email: unknown; password: unknown; name: unknown },
  headers: Headers,
): Promise<SignupResult> {
  let account: { email: string; password: string; name: string };
  try {
    account = validateAccountInput(input);
  } catch (err) {
    if (err instanceof SetupInputError) return { ok: false, error: 'invalid_input', field: err.field };
    throw err;
  }
  const db = getDb();
  purgeUnverified(db); // lazily, besides the worker's tick (review I2)
  const token = typeof input.invite === 'string' ? input.invite.trim() : '';
  let gate: SignupGate;
  if (token) {
    // Read first, so a wrong address doesn't spend the invite; the UPDATE below is still what decides.
    const found = findInvite(db, token);
    if (found.status !== 'ok') return { ok: false, error: inviteError(found.status) };
    if (found.invite!.email && found.invite!.email !== account.email) return { ok: false, error: 'invite_email_mismatch' };
    const invite = consumeInvite(db, token);
    if (!invite) {
      const now = findInvite(db, token).status;
      return { ok: false, error: now === 'ok' ? 'invite_used' : inviteError(now) };
    }
    gate = { email: account.email, mode: 'invite', inviteId: invite.id, roles: invite.roles, verified: invite.email !== null || !isEmailSetUp(db) };
  } else {
    if (!isSignupOpen(db)) return { ok: false, error: 'signup_closed' };
    // Review I1: the global hourly cap, the per-address cooldown and (Task 11) the per-IP cap. A hit gets the same
    // answer as a normal open sign-up, so it says nothing about the address.
    if (!takeOpenSignup(account.email, clientIp(headers))) return { ok: true, status: 'verify' };
    gate = { email: account.email, mode: 'open', roles: ['student'], verified: false };
  }

  // An address held only by an unverified account is taken over by this sign-up (review I2).
  replaceUnverified(db, account.email);
  try {
    await runSignupGate(gate, () => getAuth().api.signUpEmail({ body: account, headers }));
  } catch (err) {
    if (err instanceof APIError) return { ok: false, error: 'failed' };
    throw err;
  }
  // Better Auth answers an existing address with a look-alike success (requireEmailVerification), so the gate
  // tells whether an account was really made. Unverified sign-ups keep that look-alike answer: "check your email".
  if (!gate.createdUserId) return gate.verified ? { ok: false, error: 'email_taken' } : { ok: true, status: 'verify' };
  if (!gate.verified) return { ok: true, status: 'verify' };
  const signIn = await getAuth().api.signInEmail({ body: { email: account.email, password: account.password }, headers, asResponse: true });
  return signIn.ok ? { ok: true, status: 'signedIn', cookies: signIn.headers.getSetCookie() } : { ok: false, error: 'failed' };
}
