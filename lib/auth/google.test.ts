// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { closeDb, getDb } from '@/lib/db/client';
import { saveSmtpSettings } from '@/lib/services/mailService';
import { createTestUser } from '@/test/users';
import { getAuth } from './auth';
import { authProviders } from './providers';
import { GET as providersRoute } from '@/app/api/auth-providers/route';

// Google sign-in (N2): on only when both env values are set; tests use fake values and never reach Google.
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gait-google-'));
  process.env.GAIT_DATA_DIR = dir;
});

afterEach(() => {
  closeDb();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

function fakeGoogle() {
  vi.stubEnv('GOOGLE_CLIENT_ID', 'fake-client-id.apps.googleusercontent.com');
  vi.stubEnv('GOOGLE_CLIENT_SECRET', 'fake-secret');
}

describe('Google sign-in', () => {
  it('is off without both env values: no provider, and the client is told so', async () => {
    vi.stubEnv('GOOGLE_CLIENT_ID', 'only-the-id');
    vi.stubEnv('GOOGLE_CLIENT_SECRET', '');
    expect(getAuth().options.socialProviders?.google).toBeUndefined();
    expect(authProviders(getDb())).toEqual({ google: false, magicLink: false, passkey: true });
    await expect(getAuth().api.signInSocial({ body: { provider: 'google' }, headers: new Headers() })).rejects.toThrow();
  });

  it('with fake env values: the provider is on, link-only, and redirects to Google with our callback', async () => {
    fakeGoogle();
    const google = getAuth().options.socialProviders?.google;
    // disableSignUp also beats a client's `requestSignUp: true`, which would lift disableImplicitSignUp alone.
    expect(google).toMatchObject({ clientId: 'fake-client-id.apps.googleusercontent.com', disableImplicitSignUp: true, disableSignUp: true });
    // B9: Google links only to an existing, already verified account with the same email, and only when Google
    // itself vouches for the address (not a trusted provider, so email_verified is checked).
    const linking = getAuth().options.account?.accountLinking;
    expect(linking).toMatchObject({ enabled: true, requireLocalEmailVerified: true });
    expect(linking).not.toHaveProperty('trustedProviders');
    const res = await getAuth().api.signInSocial({ body: { provider: 'google', callbackURL: '/' }, headers: new Headers() });
    const url = new URL(res.url!);
    expect(url.hostname).toBe('accounts.google.com');
    expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:3000/api/auth/callback/google');
  });

  it('GET /api/auth-providers reports Google, magic link (SMTP set) and passkeys', async () => {
    fakeGoogle();
    saveSmtpSettings(getDb(), { host: 'smtp.example.org', port: 465, secure: true, user: '', password: '', from: 'a@example.org', to: 'b@example.org' });
    const res = providersRoute();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ google: true, magicLink: true, passkey: true });
  });

  // I1: the whole OAuth callback, with Google's token endpoint faked. An unverified Google address that matches
  // the Owner must not link or sign in; a verified one does (the positive control).
  for (const emailVerified of [false, true])
    it(`a Google profile with email_verified ${emailVerified} ${emailVerified ? 'links and signs in' : 'does NOT link or sign in'}`, async () => {
      fakeGoogle();
      const owner = await createTestUser(getDb(), { email: 'owner@example.com', roles: ['owner'] });
      const start = await getAuth().api.signInSocial({ body: { provider: 'google', callbackURL: '/', errorCallbackURL: '/login?failed=google' }, headers: new Headers(), asResponse: true });
      const cookie = start.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
      const state = new URL((await start.json()).url).searchParams.get('state')!;
      const claims = { iss: 'https://accounts.google.com', sub: 'google-sub-1', email: owner.email, email_verified: emailVerified, name: 'Mallory' };
      const idToken = ['{"alg":"none"}', JSON.stringify(claims), ''].map((p) => Buffer.from(p).toString('base64url')).join('.');
      const realFetch = globalThis.fetch;
      vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) =>
        String(input instanceof Request ? input.url : input).startsWith('https://oauth2.googleapis.com/token')
          ? new Response(JSON.stringify({ access_token: 'at', id_token: idToken, token_type: 'Bearer', expires_in: 3600 }), { headers: { 'content-type': 'application/json' } })
          : realFetch(input, init),
      );
      const res = await getAuth().handler(new Request(`http://localhost:3000/api/auth/callback/google?code=c&state=${state}`, { headers: { cookie } }));
      vi.unstubAllGlobals();
      const accounts = getDb().prepare("SELECT COUNT(*) AS n FROM account WHERE providerId = 'google'").get();
      const session = res.headers.getSetCookie().some((c) => c.startsWith('better-auth.session_token=') && !c.includes('Max-Age=0'));
      if (emailVerified) {
        expect(accounts).toEqual({ n: 1 });
        expect(session).toBe(true);
      } else {
        expect(accounts).toEqual({ n: 0 });
        expect(session).toBe(false);
        expect(res.headers.get('location')).toContain('/login?failed=google');
        expect(getDb().prepare('SELECT COUNT(*) AS n FROM session').get()).toEqual({ n: 0 });
      }
    });
});
