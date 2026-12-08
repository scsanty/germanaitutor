// Defence in depth for Tailscale Funnel, which exposes only /badges. Tailscale sets `Tailscale-Funnel-Request: ?1`
// on Funnel traffic and strips any client-supplied copy (ipn/ipnlocal/serve.go), so tailnet requests never carry
// it. A Funnel request whose path isn't a plain /badges path (no dot segments, no encoding) is refused, so an
// encoded traversal such as /badges/%2e%2e/api/... can't reach a private route even if it passes Funnel's prefix.
export const FUNNEL_HEADER = 'tailscale-funnel-request';

// Badge path segments: ids, levels, route names and "<id>.png". A leading dot is refused, so "." and ".." are too.
const SEGMENT = /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/;

export function isPublicBadgePath(pathname: string): boolean {
  if (pathname !== '/badges' && !pathname.startsWith('/badges/')) return false;
  const segments = pathname.slice('/badges'.length).split('/').slice(1);
  return segments.every((s, i) => SEGMENT.test(s) || (s === '' && i === segments.length - 1));
}

// null lets the request through. Both the raw and Next's parsed path must be plain badge paths.
export function funnelGuard(request: Request, parsedPathname: string): Response | null {
  if (!request.headers.has(FUNNEL_HEADER)) return null;
  let raw: string;
  try {
    raw = new URL(request.url).pathname;
  } catch {
    raw = '';
  }
  if (isPublicBadgePath(raw) && isPublicBadgePath(parsedPathname)) return null;
  return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
}
