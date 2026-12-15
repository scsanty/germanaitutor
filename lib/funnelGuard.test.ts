// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { NextRequest } from 'next/server';
import { proxy } from '@/proxy';
import { FUNNEL_HEADER, funnelGuard, isPublicBadgePath } from './funnelGuard';

const funnel = (path: string) => new NextRequest(`http://localhost:3000${path}`, { headers: { [FUNNEL_HEADER]: '?1' } });
const tailnet = (path: string) => new NextRequest(`http://localhost:3000${path}`);
const refused = (res: Response | null) => res !== null && res.status === 404;

describe('isPublicBadgePath', () => {
  it('accepts plain badge paths only', () => {
    for (const p of ['/badges', '/badges/', '/badges/issuer', '/badges/achievements/B1', '/badges/credentials/6f1c2a9e-0000-4000-8000-000000000001.png', '/badges/verify/abc'])
      expect(isPublicBadgePath(p)).toBe(true);
    for (const p of ['/', '/api/backup/export', '/badgesx', '/badges/../api', '/badges/./issuer', '/badges/%2e%2e/api', '/badges/..%2fapi', '/badges//issuer', '/badges/a\\..\\api'])
      expect(isPublicBadgePath(p)).toBe(false);
  });
});

describe('funnelGuard (proxy)', () => {
  it('lets a Funnel request to a badge path through', () => {
    const req = funnel('/badges/verify/abc?jwt=a.b.c');
    expect(funnelGuard(req, req.nextUrl.pathname)).toBeNull();
    expect(proxy(req).status).toBe(200);
  });

  it('refuses a Funnel request to an app path with a plain 404', async () => {
    for (const path of ['/', '/api/backup/export', '/_next/static/x.js', '/profile']) {
      const req = funnel(path);
      const res = funnelGuard(req, req.nextUrl.pathname);
      expect(refused(res)).toBe(true);
      expect(await res!.text()).toBe('Not found');
      expect(proxy(req).status).toBe(404);
    }
  });

  it('refuses encoded and literal traversals out of /badges', () => {
    for (const path of ['/badges/%2e%2e/api/backup/export', '/badges/..%2fapi/backup/export', '/badges/%2e%2e%2fapi/backup/export', '/badges/%252e%252e/api', '/badges/..%5capi', '/badges%2f..%2fapi']) {
      const req = funnel(path);
      expect(refused(funnelGuard(req, req.nextUrl.pathname))).toBe(true);
      // Even if Next's parsed path were still under /badges, an unclean raw path is refused.
      expect(refused(funnelGuard(req, '/badges/issuer'))).toBe(true);
    }
    // And a parsed path that left /badges is refused whatever the raw path says.
    expect(refused(funnelGuard(funnel('/badges/issuer'), '/api/backup/export'))).toBe(true);
  });

  it('passes every request without the Funnel header through, untouched', () => {
    for (const path of ['/', '/api/backup/export', '/badges/%2e%2e/api/backup/export']) {
      const req = tailnet(path);
      expect(funnelGuard(req, req.nextUrl.pathname)).toBeNull();
      // Accounts: the proxy now also asks for a session cookie, so the pass-through is checked signed in.
      const signedIn = new NextRequest(req.url, { headers: { cookie: 'better-auth.session_token=x' } });
      expect(proxy(signedIn).headers.get('x-middleware-next')).toBe('1');
    }
  });
});
