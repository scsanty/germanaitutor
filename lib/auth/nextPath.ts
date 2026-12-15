// The `next` page after sign-in. Only a same-site absolute path is kept (no scheme, no `//host`, no
// backslash, which browsers treat as a slash), so /login?next=… can't become an open redirect.
// Auth pages themselves fall back to home, so a sign-in never lands back on /login or /setup.
const AUTH_PAGES = ['/login', '/setup', '/signup', '/verify-email'];

export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return '/';
  if (/[\u0000-\u001f]/.test(next)) return '/';
  const path = next.split(/[?#]/)[0];
  if (AUTH_PAGES.includes(path)) return '/';
  return next;
}

export function loginUrl(next: string): string {
  const target = safeNext(next);
  return target === '/' ? '/login' : `/login?next=${encodeURIComponent(target)}`;
}
