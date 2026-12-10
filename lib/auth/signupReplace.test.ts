// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { getDb } from '@/lib/db/client';
import { purgeUnverified } from '@/lib/services/accountService';
import { listUsers, setSignupOpen } from '@/lib/services/userAdminService';
import { createTestUser } from '@/test/users';
import { count, inviteToken, makeOwner, sendMail, sessionEmail, turnOnEmail, useAuthHarness, userCount } from '@/test/signupHarness';
import { getAuth } from './auth';
import { completePendingSignup, signUp } from './signup';
import { ADDRESS_COOLDOWN_MS, resetSignupLimits } from './signupLimits';

// Task 3 review I2 and re-review N2: no password exists before the mailbox is proven, so whoever controls it ends
// up with the only password, in either order; a pending account can't squat an address; stale ones are purged.
useAuthHarness('gait-signupreplace-');
let clock = Date.now();
const join = (email: string, password: string, invite?: string) => signUp({ invite, email, password, name: 'Anna' }, new Headers());
const linkIn = (text: string) => /https?:\/\/\S+/.exec(text)?.[0] ?? '';
const cookieOf = (cookies: string[]) => cookies.map((c) => c.split(';')[0]).join('; ');
const tokenOf = (url: string) => new URL(url).searchParams.get('token');
const finish = (url: string, password: string) => completePendingSignup({ token: tokenOf(url), password }, new Headers());
const mailedLinks = () => sendMail.mock.calls.map((c) => linkIn(c[0].text));
const credentials = (email: string) =>
  count(`SELECT COUNT(*) AS n FROM account a JOIN "user" u ON u.id = a.userId WHERE u.email = ? AND a.providerId = 'credential'`, email);
const signInStatus = async (email: string, password: string) =>
  (await getAuth().api.signInEmail({ body: { email, password }, asResponse: true })).status;

async function openUp() {
  const owner = await makeOwner();
  turnOnEmail();
  setSignupOpen(getDb(), true);
  clock = Date.now();
  resetSignupLimits(() => clock);
  return owner;
}

describe('an address whose email is not proven yet (both orders, re-review N2)', () => {
  it('squatter first, then the real person: only the mailbox owner\'s password ever works', async () => {
    await openUp();
    expect(await join('anna@example.com', 'squatter password')).toEqual({ ok: true, status: 'verify' });
    expect(credentials('anna@example.com')).toBe(0); // the squatter's password was never stored
    expect(await signInStatus('anna@example.com', 'squatter password')).toBe(401);
    clock += ADDRESS_COOLDOWN_MS;
    expect(await join('anna@example.com', 'ignored')).toEqual({ ok: true, status: 'verify' });
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(2));
    expect(sendMail.mock.calls.every((c) => c[0].to === 'anna@example.com')).toBe(true);
    expect(count(`SELECT COUNT(*) AS n FROM "user" WHERE email = 'anna@example.com'`)).toBe(1);

    const [first, latest] = mailedLinks();
    const done = await finish(latest, 'annas own password');
    expect(done).toMatchObject({ ok: true, status: 'signedIn' });
    if (done.ok && done.status === 'signedIn') expect(await sessionEmail(cookieOf(done.cookies))).toBe('anna@example.com');
    expect(await finish(first, 'squatter password')).toEqual({ ok: false, error: 'link_invalid' }); // single use: all links die
    expect(await signInStatus('anna@example.com', 'annas own password')).toBe(200);
    expect(await signInStatus('anna@example.com', 'squatter password')).toBe(401);
  });

  it('the real person first, then the attacker: the attacker plants no password, and Anna\'s first link still works', async () => {
    await openUp();
    await join('anna@example.com', 'ignored');
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(1));
    clock += ADDRESS_COOLDOWN_MS;
    await join('anna@example.com', 'attacker password');
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(2));
    expect(credentials('anna@example.com')).toBe(0);
    const [annasLink, secondLink] = mailedLinks();
    expect(await finish(annasLink, 'annas own password')).toMatchObject({ ok: true, status: 'signedIn' });
    expect(await finish(secondLink, 'attacker password')).toEqual({ ok: false, error: 'link_invalid' });
    expect(await signInStatus('anna@example.com', 'annas own password')).toBe(200);
    expect(await signInStatus('anna@example.com', 'attacker password')).toBe(401);
    expect(credentials('anna@example.com')).toBe(1);
  });

  it('a pending account that still has a password from before this flow loses it at the next sign-up', async () => {
    await openUp();
    const legacy = await createTestUser(getDb(), { email: 'anna@example.com', password: 'squatter password' });
    getDb().prepare('UPDATE "user" SET emailVerified = 0 WHERE id = ?').run(legacy.id);
    expect(credentials('anna@example.com')).toBe(1);
    await join('anna@example.com', 'ignored');
    expect(credentials('anna@example.com')).toBe(0);
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(1));
    await finish(mailedLinks()[0], 'annas own password');
    expect(await signInStatus('anna@example.com', 'squatter password')).toBe(401);
  });

  it('a later sign-up never touches a finished (verified) account', async () => {
    await openUp();
    await join('anna@example.com', 'ignored');
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(1));
    await finish(mailedLinks()[0], 'annas own password');
    clock += ADDRESS_COOLDOWN_MS;
    expect(await join('anna@example.com', 'attacker password')).toEqual({ ok: true, status: 'verify' });
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(await signInStatus('anna@example.com', 'annas own password')).toBe(200);
  });

  it('a bound invite takes over a pending address and signs in (not email_taken), and the pending links die', async () => {
    const owner = await openUp();
    await join('anna@example.com', 'squatter password');
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(1));
    const squatterLink = mailedLinks()[0];
    const token = await inviteToken(owner.id, { email: 'anna@example.com', roles: ['content_admin'] });
    expect(await join('anna@example.com', 'annas own password', token)).toMatchObject({ ok: true, status: 'signedIn' });
    expect(await finish(squatterLink, 'squatter password')).toEqual({ ok: false, error: 'link_invalid' });
    expect(await signInStatus('anna@example.com', 'annas own password')).toBe(200);
    expect(await signInStatus('anna@example.com', 'squatter password')).toBe(401);
    expect(listUsers(getDb()).find((u) => u.email === 'anna@example.com')).toMatchObject({ verified: true, roles: ['content_admin', 'student'] });
  });

  it('never replaces a verified account', async () => {
    const owner = await openUp();
    await createTestUser(getDb(), { email: 'anna@example.com', password: 'annas real password' });
    expect(await join('anna@example.com', 'squatter password')).toEqual({ ok: true, status: 'verify' });
    const token = await inviteToken(owner.id, { email: 'anna@example.com' });
    expect(await join('anna@example.com', 'squatter password', token)).toEqual({ ok: false, error: 'email_taken' });
    expect(await signInStatus('anna@example.com', 'annas real password')).toBe(200);
  });
});

describe('purging unverified accounts', () => {
  it('removes only unverified accounts whose latest link is older than the 24-hour window', async () => {
    await makeOwner();
    const old = await createTestUser(getDb(), { email: 'old@example.com' });
    const fresh = await createTestUser(getDb(), { email: 'fresh@example.com' });
    const oldVerified = await createTestUser(getDb(), { email: 'kept@example.com' });
    const dayAgo = new Date(Date.now() - 24 * 60 * 60_000 - 1000).toISOString();
    getDb().prepare('UPDATE "user" SET emailVerified = 0, createdAt = ?, updatedAt = ? WHERE id = ?').run(dayAgo, dayAgo, old.id);
    getDb().prepare('UPDATE "user" SET emailVerified = 0 WHERE id = ?').run(fresh.id);
    getDb().prepare('UPDATE "user" SET createdAt = ?, updatedAt = ? WHERE id = ?').run(dayAgo, dayAgo, oldVerified.id);
    expect(purgeUnverified(getDb())).toBe(1);
    expect(listUsers(getDb()).map((u) => [u.email, u.verified])).toEqual(
      expect.arrayContaining([['fresh@example.com', false], ['kept@example.com', true]]),
    );
    expect(userCount()).toBe(3);
  });

  it('counts from the latest link sent, so a link resent late still has its full 24 hours', async () => {
    await openUp();
    const late = await createTestUser(getDb(), { email: 'late@example.com' });
    const dayAgo = new Date(Date.now() - 24 * 60 * 60_000 - 1000).toISOString();
    getDb().prepare('UPDATE "user" SET emailVerified = 0, createdAt = ?, updatedAt = ? WHERE id = ?').run(dayAgo, dayAgo, late.id);
    await getAuth().api.sendVerificationEmail({ body: { email: 'late@example.com' }, headers: new Headers() });
    expect(purgeUnverified(getDb())).toBe(0);
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(1));
    expect(await finish(mailedLinks()[0], 'a fine password')).toMatchObject({ ok: true });
  });

  it('runs lazily at each sign-up', async () => {
    const owner = await openUp();
    const old = await createTestUser(getDb(), { email: 'old@example.com' });
    getDb().prepare('UPDATE "user" SET emailVerified = 0, createdAt = ?, updatedAt = ? WHERE id = ?').run('2000-01-01T00:00:00.000Z', '2000-01-01T00:00:00.000Z', old.id);
    await join('ben@example.com', 'a fine password', await inviteToken(owner.id));
    expect(count(`SELECT COUNT(*) AS n FROM "user" WHERE email = 'old@example.com'`)).toBe(0);
  });

  it('an unverified Owner does not count as the remaining Owner', async () => {
    const owner = await makeOwner();
    const pending = await createTestUser(getDb(), { roles: ['owner', 'student'] });
    getDb().prepare('UPDATE "user" SET emailVerified = 0 WHERE id = ?').run(pending.id);
    const { setRoles } = await import('@/lib/services/userAdminService');
    expect(() => setRoles(getDb(), { actorId: owner.id, userId: owner.id, roles: [] })).toThrow(/At least one Owner/);
  });
});
