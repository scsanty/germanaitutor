// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { getDb } from '@/lib/db/client';
import { inviteToken, makeOwner, sendMail, sessionEmail, cookiesOf, turnOnEmail, useAuthHarness, userCount } from '@/test/signupHarness';
import { POST } from './route';
import { POST as FINISH } from './finish/route';

useAuthHarness('gait-signup-route-');
const post = (body: unknown, type = 'application/json') =>
  POST(new Request('http://localhost:3000/api/signup', { method: 'POST', headers: { 'Content-Type': type, origin: 'http://localhost:3000' }, body: JSON.stringify(body) }));
const BEN = { email: 'ben@example.com', password: 'a fine password', name: 'Ben' };

describe('POST /api/signup', () => {
  it('signs up through an invite, passes the session cookie on, and refuses the same invite again', async () => {
    const o = await makeOwner();
    const invite = await inviteToken(o.id);
    const res = await post({ ...BEN, invite });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, status: 'signedIn' });
    expect(await sessionEmail(cookiesOf(res.headers.getSetCookie()))).toBe('ben@example.com');
    const again = await post({ ...BEN, email: 'eve@example.com', invite });
    expect(again.status).toBe(409);
    expect(await again.json()).toEqual({ error: 'invite_used' });
    expect(userCount()).toBe(2);
  });

  it('answers "check your email" without a cookie when the account must verify', async () => {
    turnOnEmail();
    const o = await makeOwner();
    const res = await post({ ...BEN, invite: await inviteToken(o.id) });
    expect(await res.json()).toEqual({ ok: true, status: 'verify' });
    expect(res.headers.getSetCookie()).toEqual([]);
  });

  it('maps refusals to statuses', async () => {
    const o = await makeOwner();
    expect((await post(BEN)).status).toBe(403); // closed
    expect((await post({ ...BEN, invite: 'unknown' })).status).toBe(404);
    const expired = await inviteToken(o.id);
    getDb().prepare('UPDATE invites SET expires_at = ?').run('2000-01-01T00:00:00.000Z');
    expect((await post({ ...BEN, invite: expired })).status).toBe(410);
    const bound = await inviteToken(o.id, { email: 'someone@example.com' });
    expect((await post({ ...BEN, invite: bound })).status).toBe(400);
    const bad = await post({ ...BEN, password: 'short', invite: await inviteToken(o.id, { email: BEN.email }) });
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: 'invalid_input', field: 'password' });
    expect(userCount()).toBe(1);
  });

  it('refuses a non-JSON body and creates nothing', async () => {
    const o = await makeOwner();
    const res = await post({ ...BEN, invite: await inviteToken(o.id) }, 'text/plain');
    expect(res.status).toBe(415);
    expect(userCount()).toBe(1);
  });

  it('an unproven sign-up gets a finish link; /api/signup/finish sets the password once and passes the cookie on', async () => {
    turnOnEmail();
    const o = await makeOwner();
    const res = await post({ name: 'Ben', email: 'ben@example.com', invite: await inviteToken(o.id) });
    expect(await res.json()).toEqual({ ok: true, status: 'verify' });
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(1));
    const token = new URL(/https?:\/\/\S+/.exec(sendMail.mock.calls[0][0].text)![0]).searchParams.get('token');
    const finish = (body: unknown, type = 'application/json') =>
      FINISH(new Request('http://localhost:3000/api/signup/finish', { method: 'POST', headers: { 'Content-Type': type }, body: JSON.stringify(body) }));
    expect((await finish({ token, password: 'a fine password' }, 'text/plain')).status).toBe(415);
    const short = await finish({ token, password: 'short' });
    expect(short.status).toBe(400);
    expect(await short.json()).toEqual({ error: 'invalid_input', field: 'password' });
    const done = await finish({ token, password: 'a fine password' });
    expect(await done.json()).toEqual({ ok: true, status: 'signedIn' });
    expect(await sessionEmail(cookiesOf(done.headers.getSetCookie()))).toBe('ben@example.com');
    const again = await finish({ token, password: 'another password' });
    expect(again.status).toBe(410);
    expect(await again.json()).toEqual({ error: 'link_invalid' });
  });
});
