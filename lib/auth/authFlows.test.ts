// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { closeDb, getDb } from '@/lib/db/client';
import { saveSmtpSettings } from '@/lib/services/mailService';
import { createTestUser } from '@/test/users';
import { getAuth } from './auth';
import { SignJWT } from 'jose';
import { finishUrl, setAuthMailDeps } from './authEmail';
import { completePendingSignup } from './signup';
import { appUrl } from './appUrl';
import { resetSignupLimits } from './signupLimits';

// Magic links and email verification (plan 8 Task 2), through Better Auth's real endpoints with a fake SMTP
// transport (N1): nothing leaves the machine.
const APP = 'http://localhost:3000';
let dir: string;
const sendMail = vi.fn(async (_m: { to: string; subject: string; text: string }) => ({}));

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gait-authflows-'));
  process.env.GAIT_DATA_DIR = dir;
  sendMail.mockClear();
  resetSignupLimits(); // the per-address mail cooldown (Task 3 review I1) must not carry between tests
  setAuthMailDeps({ createTransport: (() => ({ sendMail })) as never });
});

afterEach(() => {
  setAuthMailDeps(null);
  closeDb();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

const SMTP = { host: 'smtp.example.org', port: 465, secure: true, user: '', password: '', from: 'nadoch@example.org', to: 'owner@example.org' };
const turnOnEmail = () => saveSmtpSettings(getDb(), SMTP);
const linkIn = (text: string) => /https?:\/\/\S+/.exec(text)?.[0] ?? '';
const cookiesOf = (res: Response) => res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
const userCount = () => (getDb().prepare('SELECT COUNT(*) AS n FROM "user"').get() as { n: number }).n;
const unverify = (id: string) => getDb().prepare('UPDATE "user" SET emailVerified = 0 WHERE id = ?').run(id);
const settle = () => new Promise((r) => setTimeout(r, 50));
const get = (url: string, cookie = '') => getAuth().handler(new Request(url, { headers: cookie ? { cookie } : {} }));

async function sessionUser(cookie: string): Promise<string | null> {
  const s = await getAuth().api.getSession({ headers: new Headers({ cookie }) });
  return s?.user.email ?? null;
}

describe('magic link (link-only, N7)', () => {
  it('mails the link to that address through SMTP, and the link signs the user in', async () => {
    turnOnEmail();
    const ada = await createTestUser(getDb(), { email: 'ada@example.com' });
    await getAuth().api.signInMagicLink({ body: { email: 'ada@example.com', callbackURL: '/lesson/x' }, headers: new Headers() });
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(1));
    const mail = sendMail.mock.calls[0][0];
    expect(mail.to).toBe('ada@example.com');
    const url = linkIn(mail.text);
    expect(url.startsWith(`${APP}/api/auth/magic-link/verify?token=`)).toBe(true);
    // The token is stored hashed, never as sent.
    const token = new URL(url).searchParams.get('token')!;
    expect(JSON.stringify(getDb().prepare('SELECT identifier FROM verification').all())).not.toContain(token);

    const res = await get(url);
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe(`${APP}/lesson/x`);
    expect(await sessionUser(cookiesOf(res))).toBe(ada.email);
    // One use only.
    expect((await get(url)).headers.get('location')).toContain('error=INVALID_TOKEN');
  });

  it('sends nothing for an unknown address and never creates an account', async () => {
    turnOnEmail();
    await getAuth().api.signInMagicLink({ body: { email: 'stranger@example.com' }, headers: new Headers() });
    await settle();
    expect(sendMail).not.toHaveBeenCalled();
    expect(userCount()).toBe(0);
  });

  it('refuses to sign in a user deleted after the link was sent, without recreating them', async () => {
    turnOnEmail();
    const ada = await createTestUser(getDb(), { email: 'ada@example.com' });
    await getAuth().api.signInMagicLink({ body: { email: ada.email, errorCallbackURL: '/login?failed=magic-link' }, headers: new Headers() });
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(1));
    getDb().prepare('DELETE FROM "user" WHERE id = ?').run(ada.id);
    const res = await get(linkIn(sendMail.mock.calls[0][0].text));
    expect(res.headers.get('location')).toContain('error=new_user_signup_disabled');
    expect(res.headers.getSetCookie().join()).not.toContain('session_token=');
    expect(userCount()).toBe(0);
  });

  it('sends nothing to an unverified account (it verifies through the verification email)', async () => {
    turnOnEmail();
    const ada = await createTestUser(getDb(), { email: 'ada@example.com' });
    unverify(ada.id);
    await getAuth().api.signInMagicLink({ body: { email: ada.email }, headers: new Headers() });
    await settle();
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('is refused while email is not set up', async () => {
    await createTestUser(getDb(), { email: 'ada@example.com' });
    await expect(getAuth().api.signInMagicLink({ body: { email: 'ada@example.com' }, headers: new Headers() })).rejects.toThrow(/not set up/i);
    expect(sendMail).not.toHaveBeenCalled();
  });
});

describe('email verification (M-5, B9)', () => {
  it('an unverified user cannot sign in with the right password, and gets no session', async () => {
    turnOnEmail();
    const ada = await createTestUser(getDb(), { email: 'ada@example.com', password: 'a long password' });
    unverify(ada.id);
    const res = await getAuth().api.signInEmail({ body: { email: ada.email, password: 'a long password' }, asResponse: true });
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe('EMAIL_NOT_VERIFIED');
    expect(getDb().prepare('SELECT COUNT(*) AS n FROM session').get()).toEqual({ n: 0 });
  });

  it('a wrong password still says only "wrong password", so verification state does not leak', async () => {
    const ada = await createTestUser(getDb(), { email: 'ada@example.com' });
    unverify(ada.id);
    const res = await getAuth().api.signInEmail({ body: { email: ada.email, password: 'not the password' }, asResponse: true });
    expect(res.status).toBe(401);
  });

  it('Resend mails a finish link (re-review N2): choosing the password verifies and signs in; the old password is gone', async () => {
    turnOnEmail();
    const ada = await createTestUser(getDb(), { email: 'ada@example.com', password: 'a long password' });
    unverify(ada.id);
    await getAuth().api.sendVerificationEmail({ body: { email: ada.email, callbackURL: 'https://evil.example/' }, headers: new Headers() });
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(1));
    const mail = sendMail.mock.calls[0][0];
    expect(mail.to).toBe(ada.email);
    const url = linkIn(mail.text);
    expect(url.startsWith(`${APP}/signup/finish?token=`)).toBe(true);
    expect(url).not.toContain('evil');

    const done = await completePendingSignup({ token: new URL(url).searchParams.get('token'), password: 'a chosen password' }, new Headers());
    expect(done).toMatchObject({ ok: true, status: 'signedIn' });
    if (done.ok && done.status === 'signedIn') expect(await sessionUser(done.cookies.map((c) => c.split(';')[0]).join('; '))).toBe(ada.email);
    expect(getDb().prepare('SELECT emailVerified FROM "user" WHERE id = ?').get(ada.id)).toEqual({ emailVerified: 1 });
    expect((await getAuth().api.signInEmail({ body: { email: ada.email, password: 'a long password' }, asResponse: true })).status).toBe(401);
    expect((await getAuth().api.signInEmail({ body: { email: ada.email, password: 'a chosen password' }, asResponse: true })).status).toBe(200);
  });

  it('while email is not set up, Resend is refused the same way for every address (no account probing)', async () => {
    const ada = await createTestUser(getDb(), { email: 'ada@example.com' });
    unverify(ada.id);
    for (const email of [ada.email, 'stranger@example.com'])
      await expect(getAuth().api.sendVerificationEmail({ body: { email }, headers: new Headers() })).rejects.toThrow(/not set up/i);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('Better Auth\'s own verify link is refused, even a genuinely signed one, and leaves the user unverified (re-review N2)', async () => {
    const ada = await createTestUser(getDb(), { email: 'ada@example.com' });
    unverify(ada.id);
    const secret = (await getAuth().$context).secret;
    const genuine = await new SignJWT({ email: ada.email, userId: ada.id })
      .setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('1h').sign(new TextEncoder().encode(secret));
    for (const token of [genuine, 'forged']) {
      const res = await get(`${APP}/api/auth/verify-email?token=${token}&callbackURL=${encodeURIComponent('/verify-email?verified=1')}`);
      expect(res.headers.get('location')).toBe('/verify-email?error=INVALID_TOKEN');
      expect(res.headers.getSetCookie()).toEqual([]);
    }
    expect(getDb().prepare('SELECT emailVerified FROM "user" WHERE id = ?').get(ada.id)).toEqual({ emailVerified: 0 });
  });

  it('no session is ever created for an unverified user, whatever the sign-in method (passkey, Google, …)', async () => {
    const ada = await createTestUser(getDb(), { email: 'ada@example.com' });
    unverify(ada.id);
    const ctx = await getAuth().$context;
    expect(await ctx.internalAdapter.createSession(ada.id)).toBeNull();
    getDb().prepare('UPDATE "user" SET emailVerified = 1 WHERE id = ?').run(ada.id);
    expect(await ctx.internalAdapter.createSession(ada.id)).toMatchObject({ userId: ada.id });
  });
});

// I2 / M1: the send runs off the response path, so neither a slow nor a failing mail server tells a verified (or
// pending) account apart from an unknown address.
describe('sending never shapes the answer', () => {
  const slow = () => setAuthMailDeps({ createTransport: (() => ({ sendMail: () => new Promise((r) => setTimeout(r, 1500)) })) as never });
  const broken = () => setAuthMailDeps({ createTransport: (() => ({ sendMail: async () => { throw new Error('SMTP down'); } })) as never });
  const timed = async (run: () => Promise<Response>) => {
    const started = Date.now();
    const res = await run();
    return { status: res.status, body: await res.text(), ms: Date.now() - started };
  };
  const magic = (email: string) => () => getAuth().api.signInMagicLink({ body: { email }, headers: new Headers(), asResponse: true });
  const resend = (email: string) => () => getAuth().api.sendVerificationEmail({ body: { email }, headers: new Headers(), asResponse: true });

  for (const [name, transport] of [['slow', slow], ['failing', broken]] as const)
    it(`magic link: same status, body and timing for verified, unverified and unknown with a ${name} mail server`, async () => {
      turnOnEmail();
      const ada = await createTestUser(getDb(), { email: 'ada@example.com' });
      const bob = await createTestUser(getDb(), { email: 'bob@example.com' });
      unverify(bob.id);
      transport();
      const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
      const answers = [await timed(magic(ada.email)), await timed(magic(bob.email)), await timed(magic('nobody@example.com'))];
      for (const a of answers) {
        expect({ status: a.status, body: a.body }).toEqual({ status: 200, body: '{"status":true}' });
        expect(a.ms).toBeLessThan(500); // the slow server takes 1500 ms
      }
      if (name === 'failing') await vi.waitFor(() => expect(errors).toHaveBeenCalledWith(expect.stringContaining('could not send'), 'SMTP down'));
      errors.mockRestore();
    });

  for (const [name, transport] of [['slow', slow], ['failing', broken]] as const)
    it(`Resend: same answer for a pending account and a stranger with a ${name} mail server`, async () => {
      turnOnEmail();
      const bob = await createTestUser(getDb(), { email: 'bob@example.com' });
      unverify(bob.id);
      transport();
      const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
      const [pending, stranger] = [await timed(resend(bob.email)), await timed(resend('nobody@example.com'))];
      for (const a of [pending, stranger]) {
        expect({ status: a.status, body: a.body }).toEqual({ status: 200, body: '{"status":true}' });
        expect(a.ms).toBeLessThan(1000); // Better Auth's 500 ms floor holds; the 1500 ms send is not awaited
      }
      if (name === 'failing') await vi.waitFor(() => expect(errors).toHaveBeenCalled());
      errors.mockRestore();
    });
});


// Review M3: APP_URL with trailing slashes must not produce "//api/auth/…" links or a slash-ended trusted origin.
describe('APP_URL normalisation', () => {
  it('strips trailing slashes, so the emailed links and the trusted origin stay exact', async () => {
    vi.stubEnv('APP_URL', 'http://localhost:3000//');
    expect(appUrl()).toBe('http://localhost:3000');
    expect(finishUrl('t')).toBe(`${APP}/signup/finish?token=t`);
    expect(getAuth().options.trustedOrigins).toContain(APP);
    turnOnEmail();
    const bob = await createTestUser(getDb(), { email: 'bob@example.com' });
    unverify(bob.id);
    await getAuth().api.sendVerificationEmail({ body: { email: bob.email }, headers: new Headers() });
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(1));
    const link = linkIn(sendMail.mock.calls[0][0].text);
    expect(link.startsWith(`${APP}/signup/finish?token=`)).toBe(true);
    expect(await completePendingSignup({ token: new URL(link).searchParams.get('token'), password: 'bobs new password' }, new Headers())).toMatchObject({ ok: true });
  });
});
