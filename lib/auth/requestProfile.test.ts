// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

vi.mock('@/lib/auth/session', async () => (await import('@/test/session')).sessionModuleMock());
let acceptLanguage: string | null = null;
vi.mock('next/headers', () => ({ headers: async () => new Headers(acceptLanguage ? { 'accept-language': acceptLanguage } : {}) }));

import { closeDb, getDb } from '@/lib/db/client';
import { createProfileService } from '@/lib/services/profileService';
import { mockSignedOut, signInAs } from '@/test/session';
import { getProfileForRequest, localeFromAcceptLanguage } from './requestProfile';

describe('localeFromAcceptLanguage', () => {
  it('picks German only when the browser prefers it over English', () => {
    expect(localeFromAcceptLanguage(null)).toBe('en');
    expect(localeFromAcceptLanguage('de-DE,de;q=0.9,en;q=0.8')).toBe('de');
    expect(localeFromAcceptLanguage('en-US,en;q=0.9,de;q=0.8')).toBe('en');
    expect(localeFromAcceptLanguage('fr-FR,de;q=0.5')).toBe('de');
    expect(localeFromAcceptLanguage('fr-FR')).toBe('en');
    expect(localeFromAcceptLanguage('de;q=0')).toBe('en');
  });
});

describe('getProfileForRequest (S6, S12)', () => {
  beforeEach(() => {
    process.env.GAIT_DATA_DIR = mkdtempSync(join(tmpdir(), 'gait-request-profile-'));
  });
  afterEach(() => {
    closeDb();
    delete process.env.GAIT_DATA_DIR;
    acceptLanguage = null;
  });

  it("signed out: the browser's language and the system theme, and no profile row", async () => {
    mockSignedOut();
    acceptLanguage = 'de-AT,de;q=0.9';
    expect(await getProfileForRequest()).toEqual({ uiLanguage: 'de', theme: 'system', soundEnabled: true });
    expect(getDb().prepare('SELECT COUNT(*) AS n FROM profile').get()).toEqual({ n: 0 });
  });

  it("a new user's profile starts in the sign-up page's language with the account name; later visits keep it", async () => {
    signInAs(getDb(), { id: 'anna', name: 'Anna Schmidt' });
    acceptLanguage = 'de-DE';
    expect(await getProfileForRequest()).toMatchObject({ uiLanguage: 'de', theme: 'dark' });
    expect(createProfileService(getDb(), { userId: 'anna' }).getProfile()).toMatchObject({ displayName: 'Anna Schmidt', uiLanguage: 'de' });
    acceptLanguage = 'en-US';
    expect((await getProfileForRequest()).uiLanguage).toBe('de');
  });

  it("reads the signed-in user's own profile, never another's", async () => {
    signInAs(getDb(), { id: 'anna' });
    createProfileService(getDb(), { userId: 'anna' }).updateProfile({ theme: 'light', uiLanguage: 'de' });
    signInAs(getDb(), { id: 'ben' });
    expect(await getProfileForRequest()).toMatchObject({ uiLanguage: 'en', theme: 'dark' });
  });
});
