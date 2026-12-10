// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { closeDb, getDb } from '@/lib/db/client';
import { createTestUser } from '@/test/users';
import { SoftAuthenticator } from '@/test/softAuthenticator';
import { getAuth } from './auth';

// Passkeys end to end through Better Auth's handler, with a software authenticator. This also proves the
// passkey plugin works with the duplicate @better-auth/core (better-auth's nested 1.7.28 next to the 1.7.30
// the plugin resolves).
const APP = 'http://localhost:3000';
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gait-passkey-'));
  process.env.GAIT_DATA_DIR = dir;
});

afterEach(() => {
  closeDb();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

type Jar = Map<string, string>;
const header = (jar: Jar) => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
function keep(jar: Jar, res: Response): Response {
  for (const c of res.headers.getSetCookie()) {
    const [pair] = c.split(';');
    const i = pair.indexOf('=');
    jar.set(pair.slice(0, i), pair.slice(i + 1));
  }
  return res;
}
const call = async (jar: Jar, path: string, body?: unknown) =>
  keep(
    jar,
    await getAuth().handler(
      new Request(`${APP}/api/auth${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { cookie: header(jar), origin: APP, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    ),
  );

async function signedIn(email: string): Promise<Jar> {
  const jar: Jar = new Map();
  const res = await call(jar, '/sign-in/email', { email, password: 'test password 123' });
  expect(res.status).toBe(200);
  return jar;
}

async function register(jar: Jar, device: SoftAuthenticator) {
  const options = await call(jar, '/passkey/generate-register-options');
  expect(options.status).toBe(200);
  const { challenge, rp } = await options.json();
  expect(rp).toEqual({ id: 'localhost', name: 'NaDoch!' });
  return call(jar, '/passkey/verify-registration', { response: device.register(challenge), name: 'Laptop' });
}

async function signInWith(device: SoftAuthenticator) {
  const jar: Jar = new Map();
  const { challenge } = await (await call(jar, '/passkey/generate-authenticate-options')).json();
  const res = await call(jar, '/passkey/verify-authentication', { response: device.authenticate(challenge) });
  return { res, jar };
}

const sessionEmail = async (jar: Jar) => (await getAuth().api.getSession({ headers: new Headers({ cookie: header(jar) }) }))?.user.email ?? null;

describe('passkeys (real registration and sign-in round trip)', () => {
  it('a signed-in user adds a passkey, lists it, and later signs in with it alone', async () => {
    const ada = await createTestUser(getDb(), { email: 'ada@example.com' });
    const device = new SoftAuthenticator('localhost', APP);
    const jar = await signedIn(ada.email);
    expect((await register(jar, device)).status).toBe(200);
    const list = await (await call(jar, '/passkey/list-user-passkeys')).json();
    expect(list).toMatchObject([{ name: 'Laptop', userId: ada.id }]);

    const { res, jar: fresh } = await signInWith(device);
    expect(res.status).toBe(200);
    expect(await sessionEmail(fresh)).toBe(ada.email);
    expect(getDb().prepare('SELECT counter FROM passkey').get()).toEqual({ counter: 1 });
  });

  it('refuses an assertion made for another origin, and an unknown passkey', async () => {
    const ada = await createTestUser(getDb(), { email: 'ada@example.com' });
    const jar = await signedIn(ada.email);
    const phishingOrigin = new SoftAuthenticator('localhost', 'https://evil.example');
    expect((await register(jar, phishingOrigin)).status).toBe(400);
    expect(getDb().prepare('SELECT COUNT(*) AS n FROM passkey').get()).toEqual({ n: 0 });
    const { res, jar: fresh } = await signInWith(new SoftAuthenticator('localhost', APP));
    expect(res.status).toBe(401);
    expect(await sessionEmail(fresh)).toBeNull();
  });

  it('registration needs a session', async () => {
    const res = await call(new Map(), '/passkey/generate-register-options');
    expect(res.status).toBe(401);
  });

  it('a passkey of a user whose email is unverified gives no session', async () => {
    const ada = await createTestUser(getDb(), { email: 'ada@example.com' });
    const device = new SoftAuthenticator('localhost', APP);
    await register(await signedIn(ada.email), device);
    getDb().prepare('UPDATE "user" SET emailVerified = 0 WHERE id = ?').run(ada.id);
    const { res, jar } = await signInWith(device);
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(await sessionEmail(jar)).toBeNull();
  });

  it('removing a passkey stops it from signing in; another user cannot remove it', async () => {
    const ada = await createTestUser(getDb(), { email: 'ada@example.com' });
    const bob = await createTestUser(getDb(), { email: 'bob@example.com' });
    const device = new SoftAuthenticator('localhost', APP);
    const jar = await signedIn(ada.email);
    await register(jar, device);
    const [{ id }] = await (await call(jar, '/passkey/list-user-passkeys')).json();
    expect((await call(await signedIn(bob.email), '/passkey/delete-passkey', { id })).status).toBeGreaterThanOrEqual(400);
    expect((await call(jar, '/passkey/delete-passkey', { id })).status).toBe(200);
    expect((await signInWith(device)).res.status).toBe(401);
  });
});
