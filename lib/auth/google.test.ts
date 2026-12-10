// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { closeDb, getDb } from '@/lib/db/client';
import { saveSmtpSettings } from '@/lib/services/mailService';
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
    // B9: Google links only to an existing, already verified account with the same email.
    expect(getAuth().options.account?.accountLinking).toMatchObject({ enabled: true, trustedProviders: ['google'], requireLocalEmailVerified: true });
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
});
