// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { getDb } from '@/lib/db/client';
import { setSignupOpen } from '@/lib/services/userAdminService';
import { directSignUp, makeOwner, rolesOf, sendMail, settle, turnOnEmail, useAuthHarness, userCount, verifiedOf } from '@/test/signupHarness';
import { getAuth } from './auth';
import { signUp } from './signup';
import { runSignupGate } from './signupGate';

// Open sign-up and the gate in front of Better Auth's user creation (plan 8 Task 3; preflight B9, N7).
useAuthHarness('gait-signupgate-');
const join = (email: string, invite?: string) => signUp({ invite, email, password: 'a fine password', name: 'Walk In' }, new Headers());
const createUserDirectly = async (email: string) => {
  const ctx = await getAuth().$context;
  return ctx.internalAdapter.createUser({ email, name: 'X', emailVerified: true }, { method: 'oauth', oauth: { providerId: 'google' } } as never);
};

describe('without an invite', () => {
  it('is refused while sign-up is closed, through our route and through Better Auth directly', async () => {
    await makeOwner();
    turnOnEmail();
    expect(await join('walk-in@example.com')).toEqual({ ok: false, error: 'signup_closed' });
    const res = await directSignUp('walk-in@example.com');
    expect(res.ok).toBe(false);
    expect(userCount()).toBe(1);
  });

  it('is allowed while open: a student account that must verify its email, with the link mailed', async () => {
    await makeOwner();
    turnOnEmail();
    setSignupOpen(getDb(), true);
    expect(await join('walk-in@example.com')).toEqual({ ok: true, status: 'verify' });
    expect(verifiedOf('walk-in@example.com')).toBe(0);
    expect(rolesOf('walk-in@example.com')).toEqual(['student']);
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(1));
    expect(sendMail.mock.calls[0][0].to).toBe('walk-in@example.com');
  });

  it('while open, an existing address gets the same answer and no second account', async () => {
    await makeOwner();
    turnOnEmail();
    setSignupOpen(getDb(), true);
    expect(await join('owner@example.com')).toEqual({ ok: true, status: 'verify' });
    expect(userCount()).toBe(1);
  });

  it('counts as closed when email was removed after the switch went on', async () => {
    await makeOwner();
    turnOnEmail();
    setSignupOpen(getDb(), true);
    getDb().prepare(`DELETE FROM app_settings WHERE key = 'smtp'`).run();
    expect(await join('walk-in@example.com')).toEqual({ ok: false, error: 'signup_closed' });
    expect(userCount()).toBe(1);
  });

  it('even while open, Better Auth endpoint stays shut: only /api/signup creates accounts', async () => {
    await makeOwner();
    turnOnEmail();
    setSignupOpen(getDb(), true);
    const res = await directSignUp('walk-in@example.com');
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: 'SIGNUP_CLOSED' }); // refused at the door, before any lookup
    expect(userCount()).toBe(1);
  });
});

describe('the gate (N7: Google, magic link and passkeys never create accounts)', () => {
  it('refuses any user creation outside a sign-up, even with open sign-up on', async () => {
    await makeOwner();
    turnOnEmail();
    setSignupOpen(getDb(), true);
    expect(await createUserDirectly('google-user@example.com')).toBeNull();
    expect(userCount()).toBe(1);
  });

  it('lets one account through per gate, and only for the gated address', async () => {
    await makeOwner();
    const gate = { email: 'ben@example.com', mode: 'invite' as const, roles: ['student' as const], verified: true };
    expect(await runSignupGate({ ...gate }, () => createUserDirectly('eve@example.com'))).toBeNull();
    const g = { ...gate };
    await runSignupGate(g, async () => {
      expect(await createUserDirectly('ben@example.com')).not.toBeNull();
      expect(await createUserDirectly('ben2@example.com')).toBeNull();
    });
    expect(userCount()).toBe(2);
    await settle();
  });

  it('a magic link for an unknown address creates nothing while sign-up is open', async () => {
    await makeOwner();
    turnOnEmail();
    setSignupOpen(getDb(), true);
    await getAuth().api.signInMagicLink({ body: { email: 'stranger@example.com' }, headers: new Headers() });
    await settle();
    expect(sendMail).not.toHaveBeenCalled();
    expect(userCount()).toBe(1);
  });
});
