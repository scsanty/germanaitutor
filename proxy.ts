import { NextResponse, type NextRequest } from 'next/server';
import { getSessionCookie } from 'better-auth/cookies';
import { funnelGuard, isPublicBadgePath } from '@/lib/funnelGuard';

// Next 16's proxy (formerly middleware). It has no matcher on purpose, so it runs on every request, static files
// included (preflight B4): a matcher would take some Funnel paths out of the guard. The order is fixed:
//   1. the Funnel guard, unchanged and first;
//   2. refuse encoded or literal traversal in the raw and parsed path;
//   3. static files by exact prefix;
//   4. public paths, checked strictly on both the raw and the parsed path;
//   5. the session cookie's presence. Pages and routes still check the real session (lib/auth/session.ts).

const STATIC_PREFIXES = ['/_next/', '/brand/', '/icons/'];
const STATIC_FILES = new Set(['/favicon.ico', '/icon.svg', '/apple-icon.png', '/manifest.webmanifest']);
// /api/setup refuses on its own once a user exists (lib/auth/setup.ts); /setup redirects to /login then.
// /api/auth-providers says which sign-in buttons to show (S4). /api/signup creates accounts only through a valid
// invite or open sign-up (lib/auth/signup.ts); /signup/finish and its API take the emailed single-use link.
const PUBLIC_PATHS = new Set(['/login', '/signup', '/setup', '/verify-email', '/privacy', '/impressum', '/api/setup', '/api/signup', '/signup/finish', '/api/signup/finish', '/api/auth-providers']);
// Same rule as the badge paths: no leading dot, so no "." or ".." segment.
const SEGMENT = /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/;
const ENCODED_OR_BACKSLASH = /%2e|%2f|%5c|\\/i;

// The path exactly as it appears in request.url, before any URL parsing.
function rawPathOf(url: string): string {
  const start = url.indexOf('/', url.indexOf('//') + 2);
  if (start < 0) return '/';
  const path = url.slice(start);
  const end = path.search(/[?#]/);
  return end < 0 ? path : path.slice(0, end);
}

function hasDotSegment(path: string): boolean {
  return path.split('/').some((s) => s === '.' || s === '..');
}

// Unsafe if the path, or the path decoded once, has an encoded dot, slash or backslash, a backslash, or a dot
// segment. Decoding once more catches double encoding (%252e). Bad percent-encoding is unsafe too.
function isUnsafePath(path: string): boolean {
  if (ENCODED_OR_BACKSLASH.test(path) || hasDotSegment(path)) return true;
  let decoded: string;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    return true;
  }
  return ENCODED_OR_BACKSLASH.test(decoded) || hasDotSegment(decoded);
}

function isAuthApiPath(path: string): boolean {
  if (!path.startsWith('/api/auth/')) return false;
  return path.slice('/api/auth/'.length).split('/').every((s) => SEGMENT.test(s));
}

function isStatic(path: string): boolean {
  return STATIC_FILES.has(path) || STATIC_PREFIXES.some((prefix) => path.startsWith(prefix));
}

function isPublic(path: string): boolean {
  return PUBLIC_PATHS.has(path) || isPublicBadgePath(path) || isAuthApiPath(path);
}

const isApi = (path: string) => path === '/api' || path.startsWith('/api/');

export function proxy(request: NextRequest) {
  const parsed = request.nextUrl.pathname;
  const funnelRefusal = funnelGuard(request, parsed);
  if (funnelRefusal) return funnelRefusal;

  const raw = rawPathOf(request.url);
  let urlPath: string;
  try {
    urlPath = new URL(request.url).pathname;
  } catch {
    urlPath = raw;
  }
  const paths = [raw, urlPath, parsed];
  if (paths.some(isUnsafePath)) {
    if (paths.some(isApi)) return NextResponse.json({ error: 'bad_path' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
    return new NextResponse('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  }

  if (paths.every(isStatic) || paths.every(isPublic)) return NextResponse.next();
  if (getSessionCookie(request)) return NextResponse.next();

  if (paths.some(isApi)) return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  const login = request.nextUrl.clone();
  login.pathname = '/login';
  login.search = '';
  login.searchParams.set('next', `${parsed}${request.nextUrl.search}`);
  return NextResponse.redirect(login);
}
