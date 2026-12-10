// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { getDb } from '@/lib/db/client';
import { setSignupOpen } from '@/lib/services/userAdminService';
import { createTestUser } from '@/test/users';
import { inviteToken, makeOwner, sendMail, settle, turnOnEmail, useAuthHarness, userCount } from '@/test/signupHarness';
import { getAuth } from './auth';
import { signUp } from './signup';
import { ADDRESS_COOLDOWN_MS, DEFAULT_SIGNUPS_PER_HOUR, resetSignupLimits, signupsPerHour } from './signupLimits';

// Task 3 review I1: /api/signup skips Better Auth's HTTP limiter, so the app caps open sign-ups and mail.
useAuthHarness('gait-signuplimits-');
let clock = Date.now();
const useClock = () => {
  clock = Date.now();
  resetSignupLimits(() => clock);
};
const join = (email: string, invite?: string) => signUp({ invite, email, password: 'a fine password', name: 'Walk In' }, new Headers());
const GENERIC = { ok: true, status: 'verify' };
async function openUp() {
  const owner = await makeOwner();
  turnOnEmail();
  setSignupOpen(getDb(), true);
  useClock();
  return owner;
}

describe('the global hourly cap', () => {
  it('defaults to 30 and reads SIGNUP_MAX_PER_HOUR', () => {
    expect(signupsPerHour()).toBe(DEFAULT_SIGNUPS_PER_HOUR);
    vi.stubEnv('SIGNUP_MAX_PER_HOUR', '5');
    expect(signupsPerHour()).toBe(5);
    vi.stubEnv('SIGNUP_MAX_PER_HOUR', 'lots');
    expect(signupsPerHour()).toBe(30);
  });

  it('past the cap, an open sign-up gets the usual answer and creates and mails nothing; an hour later it works', async () => {
    vi.stubEnv('SIGNUP_MAX_PER_HOUR', '2');
    await openUp();
    expect(await join('a@example.com')).toEqual(GENERIC);
    expect(await join('b@example.com')).toEqual(GENERIC);
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(2));
    expect(await join('c@example.com')).toEqual(GENERIC);
    await settle();
    expect(userCount()).toBe(3); // the Owner, a and b
    expect(sendMail).toHaveBeenCalledTimes(2);
    clock += 60 * 60_000;
    expect(await join('c@example.com')).toEqual(GENERIC);
    expect(userCount()).toBe(4);
  });

  it('never blocks an invite (each is one Owner-issued token)', async () => {
    vi.stubEnv('SIGNUP_MAX_PER_HOUR', '1');
    const owner = await openUp();
    await join('a@example.com');
    expect(await join('b@example.com')).toEqual(GENERIC);
    expect(await join('b@example.com', await inviteToken(owner.id, { email: 'b@example.com' }))).toMatchObject({ ok: true, status: 'signedIn' });
  });
});

describe('the per-address cooldown', () => {
  it('a repeated sign-up for one address within the cooldown does nothing, with the same answer', async () => {
    await openUp();
    expect(await join('a@example.com')).toEqual(GENERIC);
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(1));
    const first = getDb().prepare('SELECT id FROM "user" WHERE email = ?').get('a@example.com');
    expect(await join('a@example.com')).toEqual(GENERIC);
    await settle();
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(getDb().prepare('SELECT id FROM "user" WHERE email = ?').get('a@example.com')).toEqual(first);
    clock += ADDRESS_COOLDOWN_MS;
    expect(await join('a@example.com')).toEqual(GENERIC);
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(2));
  });

  it('Resend mails one link per address per cooldown, with the same answer each time', async () => {
    await openUp();
    const pending = await createTestUser(getDb(), { email: 'pending@example.com' });
    getDb().prepare('UPDATE "user" SET emailVerified = 0 WHERE id = ?').run(pending.id);
    const resend = () => getAuth().api.sendVerificationEmail({ body: { email: 'pending@example.com' }, headers: new Headers() });
    expect(await resend()).toEqual({ status: true });
    expect(await resend()).toEqual({ status: true });
    await settle();
    expect(sendMail).toHaveBeenCalledTimes(1);
    clock += ADDRESS_COOLDOWN_MS;
    await resend();
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(2));
  });
});
