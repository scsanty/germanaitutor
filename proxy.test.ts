// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { NextRequest } from 'next/server';
import { proxy } from '@/proxy';
import { FUNNEL_HEADER } from '@/lib/funnelGuard';

const SESSION = 'better-auth.session_token=abc.def';
const req = (path: string, headers: Record<string, string> = {}) => new NextRequest(`http://localhost:3000${path}`, { headers });
const signedIn = (path: string) => req(path, { cookie: SESSION });
const funnel = (path: string) => req(path, { [FUNNEL_HEADER]: '?1', cookie: SESSION });

const passes = (res: Response) => res.headers.get('x-middleware-next') === '1' && !res.headers.has('location');
const refused = (res: Response) => !passes(res) && res.status >= 400 && res.status < 500;

describe('proxy: the page guard', () => {
  it('redirects a signed-out page request to /login with the path in next', () => {
    const res = proxy(req('/lesson/x'));
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('http://localhost:3000/login?next=%2Flesson%2Fx');
  });

  it('keeps the query string in next', () => {
    const res = proxy(req('/exam?tab=b1'));
    expect(new URL(res.headers.get('location')!).searchParams.get('next')).toBe('/exam?tab=b1');
  });

  it('answers a signed-out API request with 401 JSON', async () => {
    const res = proxy(req('/api/tutoring/tree'));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'unauthorized' });
  });

  it('lets public pages, badges, Better Auth and static files through without a session', () => {
    for (const path of ['/badges/issuer', '/badges', '/badges/verify/abc', '/privacy', '/impressum', '/login', '/signup', '/setup', '/verify-email', '/api/auth-providers', '/api/signup', '/signup/finish', '/api/signup/finish', '/api/auth/sign-in/email', '/api/auth/get-session', '/_next/static/chunks/a.js', '/brand/nadoch-logo.svg', '/icons/icon-192.png', '/favicon.ico', '/icon.svg', '/apple-icon.png', '/manifest.webmanifest'])
      expect({ path, passes: passes(proxy(req(path))) }).toEqual({ path, passes: true });
  });

  it('does not treat look-alike paths as public', () => {
    for (const path of ['/login/x', '/loginx', '/privacy/../api/x', '/badgesx', '/api/auth', '/api/authx/y', '/api/auth-providers/x', '/api/auth-providersx', '/api/signup/x', '/api/signupx', '/signup/finishx', '/api/signup/finish/x', '/_nextx/y', '/brandx'])
      expect({ path, passes: passes(proxy(req(path))) }).toEqual({ path, passes: false });
  });

  it('lets a request with a session cookie through', () => {
    for (const path of ['/', '/lesson/x', '/api/tutoring/tree']) expect(passes(proxy(signedIn(path)))).toBe(true);
  });
});

describe('proxy: traversal and the Funnel guard (B4)', () => {
  it('still runs the Funnel guard first: a Funnel request to an app page gets the plain 404, even signed in', async () => {
    const res = proxy(funnel('/lesson/x'));
    expect(res.status).toBe(404);
    expect(await res.text()).toBe('Not found');
  });

  it('refuses the Funnel traversal to the backup export', () => {
    expect(proxy(funnel('/badges/%2e%2e/api/backup/export')).status).toBe(404);
  });

  it('refuses tailnet traversals out of the public prefixes when signed out', () => {
    for (const path of ['/badges/%2e%2e/api/backup/export', '/api/auth/%2e%2e/backup/export', '/api/auth/..%2fbackup/export', '/badges/..%2fapi/backup/export', '/badges/%252e%252e/api/backup/export', '/api/auth/x%5c..%5cbackup', '/badges/..%5capi'])
      expect({ path, refused: refused(proxy(req(path))) }).toEqual({ path, refused: true });
  });

  it('refuses encoded dots, slashes and backslashes in the raw path even with a session', async () => {
    for (const path of ['/lesson/a%2fb', '/lesson/%2E%2Ex', '/api/tutoring/a%5cb', '/lesson/%252e%252e']) {
      const res = proxy(signedIn(path));
      expect({ path, refused: refused(res) }).toEqual({ path, refused: true });
    }
    const api = proxy(signedIn('/api/tutoring/a%2fb'));
    expect(api.status).toBe(400);
    expect(await api.json()).toEqual({ error: 'bad_path' });
    expect(proxy(signedIn('/lesson/a%2fb')).status).toBe(404);
  });
});
