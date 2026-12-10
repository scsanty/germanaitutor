// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { getDb } from '@/lib/db/client';
import { createTestUser } from '@/test/users';
import {
  cookiesOf, count, inviteToken, makeOwner, rolesOf, sendMail, sessionEmail, settle, turnOnEmail, useAuthHarness, userCount, verifiedOf,
} from '@/test/signupHarness';
import { signUp } from './signup';

// Sign-up through an invite (plan 8 Task 3; preflight B9, N6), through the real Better Auth instance.
useAuthHarness('gait-signup-');
const PASSWORD = 'a fine password';
const join = (invite: string | undefined, email: string, name = 'Ben') => signUp({ invite, email, password: PASSWORD, name }, new Headers());
const usedBy = () => getDb().prepare('SELECT used_by, used_at IS NOT NULL AS used FROM invites').get();

describe('an invite', () => {
  it('without SMTP (N6): creates the account verified with the invite roles, signs in, and records who used it', async () => {
    const o = await makeOwner();
    const token = await inviteToken(o.id, { roles: ['content_admin'] });
    const result = await join(token, 'Ben@Example.com');
    expect(result).toMatchObject({ ok: true, status: 'signedIn' });
    if (!result.ok || result.status !== 'signedIn') return;
    expect(await sessionEmail(cookiesOf(result.cookies))).toBe('ben@example.com');
    expect(verifiedOf('ben@example.com')).toBe(1);
    expect(rolesOf('ben@example.com')).toEqual(['content_admin', 'student']);
    const ben = getDb().prepare('SELECT id FROM "user" WHERE email = ?').get('ben@example.com') as { id: string };
    expect(usedBy()).toEqual({ used_by: ben.id, used: 1 });
    await settle();
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('bound to an email, with SMTP on: the account is verified (the Owner chose the address) and no mail is sent', async () => {
    turnOnEmail();
    const o = await makeOwner();
    const token = await inviteToken(o.id, { email: 'ben@example.com' });
    expect(await join(token, 'ben@example.com')).toMatchObject({ ok: true, status: 'signedIn' });
    expect(verifiedOf('ben@example.com')).toBe(1);
    expect(rolesOf('ben@example.com')).toEqual(['student']);
    await settle();
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('bound to an email: another address is refused and the invite stays usable', async () => {
    const o = await makeOwner();
    const token = await inviteToken(o.id, { email: 'ben@example.com' });
    expect(await join(token, 'eve@example.com')).toEqual({ ok: false, error: 'invite_email_mismatch' });
    expect(userCount()).toBe(1);
    expect(usedBy()).toEqual({ used_by: null, used: 0 });
    expect(await join(token, 'ben@example.com')).toMatchObject({ ok: true });
  });

  it('unbound, with SMTP on: the account waits for verification, and the link is mailed to that address', async () => {
    turnOnEmail();
    const o = await makeOwner();
    const token = await inviteToken(o.id);
    expect(await join(token, 'ben@example.com')).toEqual({ ok: true, status: 'verify' });
    expect(verifiedOf('ben@example.com')).toBe(0);
    expect(rolesOf('ben@example.com')).toEqual(['student']);
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(1));
    expect(sendMail.mock.calls[0][0].to).toBe('ben@example.com');
    expect(sendMail.mock.calls[0][0].text).toContain('http://localhost:3000/signup/finish?token=');
    // No password exists before the mailbox is proven (re-review N2), even though one was sent.
    expect(count(`SELECT COUNT(*) AS n FROM account a JOIN "user" u ON u.id = a.userId WHERE u.email = 'ben@example.com'`)).toBe(0);
    const ben = getDb().prepare('SELECT id FROM "user" WHERE email = ?').get('ben@example.com') as { id: string };
    expect(usedBy()).toEqual({ used_by: ben.id, used: 1 });
  });

  it('works once, even while the first account is still unverified (Review Focus 3)', async () => {
    turnOnEmail();
    const o = await makeOwner();
    const token = await inviteToken(o.id);
    expect(await join(token, 'ben@example.com')).toEqual({ ok: true, status: 'verify' });
    expect(verifiedOf('ben@example.com')).toBe(0);
    expect(await join(token, 'eve@example.com', 'Eve')).toEqual({ ok: false, error: 'invite_used' });
    expect(userCount()).toBe(2); // the Owner and Ben: exactly one more
  });

  it('two simultaneous sign-ups with one token create exactly one account', async () => {
    const o = await makeOwner();
    const token = await inviteToken(o.id, { roles: ['owner'] });
    const results = await Promise.all([join(token, 'ben@example.com'), join(token, 'eve@example.com', 'Eve')]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual([{ ok: false, error: 'invite_used' }]);
    expect(userCount()).toBe(2);
    expect(count(`SELECT COUNT(*) AS n FROM user_roles WHERE role = 'owner'`)).toBe(2);
  });

  it('refuses an expired invite and an unknown token, creating nothing', async () => {
    const o = await makeOwner();
    const token = await inviteToken(o.id, { expiresInDays: 1 });
    getDb().prepare('UPDATE invites SET expires_at = ?').run(new Date(Date.now() - 1000).toISOString());
    expect(await join(token, 'ben@example.com')).toEqual({ ok: false, error: 'invite_expired' });
    expect(await join('x'.repeat(43), 'ben@example.com')).toEqual({ ok: false, error: 'invite_invalid' });
    expect(userCount()).toBe(1);
  });

  it('for an address that already has an account: refused, nothing changes, and the invite is spent', async () => {
    const o = await makeOwner();
    await createTestUser(getDb(), { email: 'ben@example.com', password: 'bens own password' });
    const token = await inviteToken(o.id, { roles: ['owner'] });
    expect(await join(token, 'ben@example.com')).toEqual({ ok: false, error: 'email_taken' });
    expect(rolesOf('ben@example.com')).toEqual(['student']);
    expect(usedBy()).toEqual({ used_by: null, used: 1 });
  });

  it('checks the input before touching the invite', async () => {
    const o = await makeOwner();
    const token = await inviteToken(o.id);
    expect(await signUp({ invite: token, email: 'ben@example.com', password: 'short', name: 'Ben' }, new Headers())).toEqual({
      ok: false, error: 'invalid_input', field: 'password',
    });
    expect(usedBy()).toEqual({ used_by: null, used: 0 });
  });
});
