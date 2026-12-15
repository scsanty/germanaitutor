// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { getDb } from '@/lib/db/client';
import { createTestUser } from '@/test/users';
import { useAuthHarness } from '@/test/signupHarness';
import { getAuth } from './auth';
import { AUTH_IP_OPTIONS, CLIENT_IP_HEADER, clientIp } from './clientIp';

// Task 11 (Task 1/3 carries): the client IP comes only from the header the reverse proxy (Tailscale Serve) writes,
// X-Forwarded-For, and only from its RIGHTMOST entry. A client can send its own X-Forwarded-For; a proxy that
// replaces it leaves one entry, one that appends puts the real address last. Either way the leftmost is the
// client's choice and must never key a limit.
const h = (init: Record<string, string>) => new Headers(init);

describe('clientIp (the app limiters)', () => {
  it('reads only X-Forwarded-For', () => {
    expect(CLIENT_IP_HEADER).toBe('x-forwarded-for');
    expect(clientIp(h({}))).toBeNull();
    expect(clientIp(h({ 'x-forwarded-for': '100.101.102.103' }))).toBe('100.101.102.103');
  });

  it('takes the rightmost entry, never the client-chosen leftmost one', () => {
    expect(clientIp(h({ 'x-forwarded-for': '6.6.6.6, 100.101.102.103' }))).toBe('100.101.102.103');
    expect(clientIp(h({ 'x-forwarded-for': '1.1.1.1,2.2.2.2 , 100.64.0.7' }))).toBe('100.64.0.7');
  });

  it('skips only loopback hops at the right end, as Better Auth does with the same trusted proxies', () => {
    expect(clientIp(h({ 'x-forwarded-for': '6.6.6.6, 100.64.0.7, 127.0.0.1' }))).toBe('100.64.0.7');
    expect(clientIp(h({ 'x-forwarded-for': '127.0.0.1' }))).toBeNull();
  });

  it('refuses a malformed rightmost entry instead of falling back to an earlier one', () => {
    expect(clientIp(h({ 'x-forwarded-for': '6.6.6.6, not-an-ip' }))).toBeNull();
    expect(clientIp(h({ 'x-forwarded-for': ' , ' }))).toBeNull();
  });

  it('ignores the other client-settable IP headers', () => {
    const spoof = { 'x-real-ip': '9.9.9.9', 'cf-connecting-ip': '9.9.9.9', 'true-client-ip': '9.9.9.9', forwarded: 'for=9.9.9.9' };
    expect(clientIp(h(spoof))).toBeNull();
    expect(clientIp(h({ ...spoof, 'x-forwarded-for': '100.64.0.7' }))).toBe('100.64.0.7');
  });

  it('normalises IPv4-mapped IPv6 and case, and keys IPv6 per address', () => {
    expect(clientIp(h({ 'x-forwarded-for': '::ffff:100.64.0.7' }))).toBe('100.64.0.7');
    expect(clientIp(h({ 'x-forwarded-for': 'FD7A:115C:A1E0::1' }))).toBe('fd7a:115c:a1e0::1');
  });

  it('gives Better Auth the same header, trusted proxies and IPv6 keying', () => {
    expect(AUTH_IP_OPTIONS).toEqual({ ipAddressHeaders: [CLIENT_IP_HEADER], trustedProxies: ['127.0.0.1/32', '::1/128'], ipv6Subnet: 128 });
  });
});

describe("Better Auth's limiter key", () => {
  useAuthHarness('gait-clientip-');

  // Better Auth stores the same getIP() result it keys its rate limiter on in session.ipAddress.
  async function signInFrom(headers: Record<string, string>): Promise<string> {
    const user = await createTestUser(getDb(), { email: `u${Math.random().toString(36).slice(2)}@example.com`, password: 'a fine password' });
    const res = await getAuth().handler(
      new Request('http://localhost:3000/api/auth/sign-in/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: 'http://localhost:3000', ...headers },
        body: JSON.stringify({ email: user.email, password: 'a fine password' }),
      }),
    );
    expect(res.status).toBe(200);
    const row = getDb().prepare('SELECT ipAddress FROM session WHERE userId = ?').get(user.id) as { ipAddress: string };
    return row.ipAddress;
  }

  it('is the rightmost X-Forwarded-For entry, not a spoofed leftmost one', async () => {
    expect(await signInFrom({ 'x-forwarded-for': '6.6.6.6, 100.101.102.103' })).toBe('100.101.102.103');
    expect(await signInFrom({ 'x-forwarded-for': '100.64.0.9' })).toBe('100.64.0.9');
  });

  it('never comes from X-Real-IP or similar headers a client can set', async () => {
    expect(await signInFrom({ 'x-real-ip': '9.9.9.9', 'cf-connecting-ip': '9.9.9.9', 'x-forwarded-for': '100.64.0.9' })).toBe('100.64.0.9');
    expect(await signInFrom({ 'x-real-ip': '9.9.9.9' })).not.toBe('9.9.9.9');
  });
});
