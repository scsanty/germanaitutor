import { isIP } from 'node:net';

// Task 11 (Task 1/3 carries): which client IP the rate limiters trust.
//
// The only way in is Tailscale Serve (deploy/tailscale/serve.json); the app's port is published on loopback only
// (docker-compose.yml). Tailscale Serve writes X-Forwarded-For with the connecting peer's address. A client can
// send its own X-Forwarded-For too: a proxy that replaces it leaves one entry, one that appends puts the real
// address LAST. So only the rightmost entry is trusted. The leftmost entry, X-Real-IP, CF-Connecting-IP,
// True-Client-IP and Forwarded are all client-settable here and are never read.
//
// Loopback is the only hop skipped from the right: nothing in this deployment appends a loopback address, but a
// trusted-proxy list is what switches Better Auth from "single entry only" to the same right-to-left walk, so the
// app and Better Auth resolve the same address. Tailnet clients (100.64.0.0/10, fd7a:115c:a1e0::/48) are never
// listed, or they'd be skipped as proxies.
export const CLIENT_IP_HEADER = 'x-forwarded-for';
const TRUSTED_PROXIES = ['127.0.0.1/32', '::1/128'];

// Better Auth's `advanced.ipAddress` (its limiter key and session.ipAddress). IPv6 is keyed per address (128):
// the auth endpoints are reachable only inside the tailnet, where each device has its own address, and a /64
// would put tailnet devices that share a prefix into one bucket.
export const AUTH_IP_OPTIONS = { ipAddressHeaders: [CLIENT_IP_HEADER], trustedProxies: TRUSTED_PROXIES, ipv6Subnet: 128 };

const isLoopback = (ip: string) => ip === '127.0.0.1' || ip === '::1';

function normalise(entry: string): string | null {
  const ip = entry.trim().toLowerCase();
  const kind = isIP(ip);
  if (kind === 4) return ip;
  if (kind !== 6) return null;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
  return mapped && isIP(mapped[1]) === 4 ? mapped[1] : ip;
}

// The client IP for the app's own limiters, or null when there is none to trust (the caller then applies only its
// global caps). A malformed rightmost entry gives null: never fall back to an earlier, client-chosen entry.
export function clientIp(headers: Headers): string | null {
  const value = headers.get(CLIENT_IP_HEADER);
  if (!value) return null;
  const entries = value.split(',').map((e) => e.trim()).filter(Boolean);
  for (let i = entries.length - 1; i >= 0; i--) {
    const ip = normalise(entries[i]);
    if (ip === null) return null;
    if (!isLoopback(ip)) return ip;
  }
  return null;
}
