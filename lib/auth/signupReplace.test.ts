// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { getDb } from '@/lib/db/client';
import { purgeUnverified } from '@/lib/services/accountService';
import { listUsers, setSignupOpen } from '@/lib/services/userAdminService';
import { createTestUser } from '@/test/users';
import { count, inviteToken, makeOwner, sendMail, sessionEmail, turnOnEmail, useAuthHarness, userCount } from '@/test/signupHarness';
import { getAuth } from './auth';
import { signUp } from './signup';
import { ADDRESS_COOLDOWN_MS, resetSignupLimits } from './signupLimits';

// Task 3 review I2: a pending (unverified) account can't squat an address, and stale ones are purged.
useAuthHarness('gait-signupreplace-');
let clock = Date.now();
const join = (email: string, password: string, invite?: string) => signUp({ invite, email, password, name: 'Anna' }, new Headers());
const linkIn = (text: string) => /https?:\/\/\S+/.exec(text)?.[0] ?? '';
const cookiesOf = (res: Response) => res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
const follow = (url: string) => getAuth().handler(new Request(url));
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

describe('a sign-up for an address held only by an unverified account', () => {
  it('replaces it: the squatter\'s link is dead, and the real person\'s link signs them in with their own password', async () => {
    await openUp();
    expect(await join('anna@example.com', 'squatter password')).toEqual({ ok: true, status: 'verify' });
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(1));
    const squatterLink = linkIn(sendMail.mock.calls[0][0].text);

    clock += ADDRESS_COOLDOWN_MS;
    expect(await join('anna@example.com', 'annas own password')).toEqual({ ok: true, status: 'verify' });
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(2));
    const annaLink = linkIn(sendMail.mock.calls[1][0].text);
    expect(sendMail.mock.calls[1][0].to).toBe('anna@example.com');
    expect(count(`SELECT COUNT(*) AS n FROM "user" WHERE email = 'anna@example.com'`)).toBe(1);

    const dead = await follow(squatterLink);
    expect(dead.headers.get('location')).toContain('error=INVALID_TOKEN');
    expect(cookiesOf(dead)).toBe('');
    const res = await follow(annaLink);
    expect(res.headers.get('location')).toBe('/verify-email?verified=1');
    expect(await sessionEmail(cookiesOf(res))).toBe('anna@example.com');
    expect(await signInStatus('anna@example.com', 'annas own password')).toBe(200);
    expect(await signInStatus('anna@example.com', 'squatter password')).toBe(401);
  });

  it('a bound invite takes over the address and signs in (not email_taken), with the invite roles', async () => {
    const owner = await openUp();
    await join('anna@example.com', 'squatter password');
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(1));
    const squatterLink = linkIn(sendMail.mock.calls[0][0].text);
    const token = await inviteToken(owner.id, { email: 'anna@example.com', roles: ['content_admin'] });
    expect(await join('anna@example.com', 'annas own password', token)).toMatchObject({ ok: true, status: 'signedIn' });
    expect((await follow(squatterLink)).headers.get('location')).toContain('error=INVALID_TOKEN');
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
  it('removes only unverified accounts older than the 24-hour link window', async () => {
    await makeOwner();
    const old = await createTestUser(getDb(), { email: 'old@example.com' });
    const fresh = await createTestUser(getDb(), { email: 'fresh@example.com' });
    const oldVerified = await createTestUser(getDb(), { email: 'kept@example.com' });
    const dayAgo = new Date(Date.now() - 24 * 60 * 60_000 - 1000).toISOString();
    getDb().prepare('UPDATE "user" SET emailVerified = 0, createdAt = ? WHERE id = ?').run(dayAgo, old.id);
    getDb().prepare('UPDATE "user" SET emailVerified = 0 WHERE id = ?').run(fresh.id);
    getDb().prepare('UPDATE "user" SET createdAt = ? WHERE id = ?').run(dayAgo, oldVerified.id);
    expect(purgeUnverified(getDb())).toBe(1);
    expect(listUsers(getDb()).map((u) => [u.email, u.verified])).toEqual(
      expect.arrayContaining([['fresh@example.com', false], ['kept@example.com', true]]),
    );
    expect(userCount()).toBe(3);
  });

  it('runs lazily at each sign-up', async () => {
    const owner = await openUp();
    const old = await createTestUser(getDb(), { email: 'old@example.com' });
    getDb().prepare('UPDATE "user" SET emailVerified = 0, createdAt = ? WHERE id = ?').run('2000-01-01T00:00:00.000Z', old.id);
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
