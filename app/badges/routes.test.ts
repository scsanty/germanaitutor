// @vitest-environment node
// The public /badges/* endpoints: no session, read-only, nothing beyond what the credential carries.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { getDb, closeDb } from '@/lib/db/client';
import { setSetting } from '@/lib/services/appSettings';
import { createCertificateService } from '@/lib/services/certificateService';
import { createProfileService } from '@/lib/services/profileService';
import { readBakedPng } from '@/lib/badges/bakePng';
import { passLevelExam } from '@/test/tutoringFixtures';
import { GET as issuer } from './issuer/route';
import { GET as achievement } from './achievements/[level]/route';
import { GET as credential } from './credentials/[id]/route';
import { GET as verify } from './verify/[id]/route';
import { testUser } from '@/test/users';

const BASE = 'https://nadoch.example.ts.net';
let prev: string | undefined;
beforeEach(() => {
  prev = process.env.GAIT_DATA_DIR;
  process.env.GAIT_DATA_DIR = mkdtempSync(join(tmpdir(), 'badges-routes-'));
  setSetting(getDb(), 'public_base_url', `${BASE}/`);
});
afterEach(() => {
  closeDb();
  if (prev === undefined) delete process.env.GAIT_DATA_DIR;
  else process.env.GAIT_DATA_DIR = prev;
});

const ctx = <K extends string>(key: K, value: string) => ({ params: Promise.resolve({ [key]: value } as Record<K, string>) });
const req = (path: string) => new Request(`http://localhost${path}`);

// A real NaDoch pass, issued through the default signer.
async function issueB1() {
  const db = getDb();
  createProfileService(db, { userId: testUser(db) }).updateProfile({ displayName: 'Anna <Schmidt>' });
  passLevelExam(db, 'generic', 'B1', undefined, undefined, testUser(db));
  return (await createCertificateService(db, { userId: testUser(db) }).issueIfEligible('generic', 'B1'))!;
}

describe('GET /badges/issuer', () => {
  it('is the issuer Profile with the current and previous public keys, and no private key', async () => {
    const empty = await (await issuer()).json();
    expect(empty.verificationMethod).toEqual([]);
    await issueB1();
    const res = await issuer();
    expect(res.headers.get('content-type')).toMatch(/application\/json/);
    const body = await res.json();
    expect(body).toMatchObject({ id: `${BASE}/badges/issuer`, type: ['Profile'], name: 'NaDoch!', url: BASE });
    expect(body.verificationMethod).toEqual([
      { id: `${BASE}/badges/issuer#key-1`, type: 'JsonWebKey', controller: `${BASE}/badges/issuer`, publicKeyJwk: { kty: 'OKP', crv: 'Ed25519', x: expect.any(String) } },
    ]);
    expect(JSON.stringify(body)).not.toMatch(/"d"|privateEnc/);
  });
});

describe('GET /badges/achievements/[level]', () => {
  it('describes the level, and is 404 for an unknown level', async () => {
    const body = await (await achievement(req('/badges/achievements/B2'), ctx('level', 'B2'))).json();
    expect(body).toMatchObject({ id: `${BASE}/badges/achievements/B2`, type: ['Achievement'], name: 'German B2 (NaDoch! track)' });
    expect(body.criteria.narrative).toEqual(expect.any(String));
    expect((await achievement(req('/badges/achievements/Z9'), ctx('level', 'Z9'))).status).toBe(404);
  });
});

describe('GET /badges/credentials/[id]', () => {
  it('returns the stored JWT as application/vc+jwt', async () => {
    const cert = await issueB1();
    const res = await credential(req(`/badges/credentials/${cert.id}`), ctx('id', cert.id));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/vc+jwt');
    expect(await res.text()).toBe(cert.credentialJwt);
  });

  it('returns the baked PNG for <id>.png', async () => {
    const cert = await issueB1();
    const res = await credential(req(`/badges/credentials/${cert.id}.png`), ctx('id', `${cert.id}.png`));
    expect(res.headers.get('content-type')).toBe('image/png');
    const png = Buffer.from(await res.arrayBuffer());
    expect(png.subarray(1, 4).toString('latin1')).toBe('PNG');
    expect(readBakedPng(png)).toBe(cert.credentialJwt);
  });

  it('is 404 for an unknown or malformed id', async () => {
    for (const id of ['nope', 'nope.png', '../x', 'a'.repeat(200)]) {
      expect((await credential(req('/badges/credentials/x'), ctx('id', id))).status).toBe(404);
    }
  });
});

describe('GET /badges/verify/[id]', () => {
  const html = async (res: Response) => ({ status: res.status, type: res.headers.get('content-type'), text: await res.text(), res });

  it('shows Valid with the holder, level, date and the mock exam notice, self-contained', async () => {
    const cert = await issueB1();
    const { status, type, text, res } = await html(await verify(req(`/badges/verify/${cert.id}`), ctx('id', cert.id)));
    expect(status).toBe(200);
    expect(type).toBe('text/html; charset=utf-8');
    expect(text).toContain('Valid');
    expect(text).not.toContain('Not valid');
    expect(text).toContain('Anna &lt;Schmidt&gt;');
    expect(text).not.toContain('Anna <Schmidt>');
    expect(text).toContain('B1');
    expect(text).toContain('2026');
    expect(text).toContain('NaDoch! mock exam — not an official telc or Goethe certificate');
    expect(text).not.toMatch(/<script|<link|\/_next\//);
    expect(text).not.toMatch(/80 ?%/);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('content-security-policy')).toBe("default-src 'none'; style-src 'unsafe-inline'; img-src data:");
  });

  it('shows Not valid for a tampered ?jwt=', async () => {
    const cert = await issueB1();
    const [h, p, s] = cert.credentialJwt.split('.');
    const payload = JSON.parse(Buffer.from(p, 'base64url').toString());
    payload.credentialSubject.name = 'Mallory';
    const tampered = [h, Buffer.from(JSON.stringify(payload)).toString('base64url'), s].join('.');
    const { text } = await html(await verify(req(`/badges/verify/${cert.id}?jwt=${tampered}`), ctx('id', cert.id)));
    expect(text).toContain('Not valid');
    expect(text).not.toContain('Mallory');
  });

  it('accepts a valid ?jwt= only for its own id', async () => {
    const cert = await issueB1();
    const own = await html(await verify(req(`/badges/verify/${cert.id}?jwt=${cert.credentialJwt}`), ctx('id', cert.id)));
    expect(own.text).not.toContain('Not valid');
    const other = await html(await verify(req(`/badges/verify/other-id?jwt=${cert.credentialJwt}`), ctx('id', 'other-id')));
    expect(other.text).toContain('Not valid');
  });

  it('is a 404 Not valid page for an unknown or malformed id', async () => {
    for (const id of ['unknown', '<script>']) {
      const { status, text } = await html(await verify(req('/badges/verify/x'), ctx('id', id)));
      expect(status).toBe(404);
      expect(text).toContain('Not valid');
      expect(text).not.toContain('<script>');
    }
  });
});

describe('unmatched /badges paths', () => {
  it('are the JSON 404, not the app not-found page', async () => {
    const { GET: root } = await import('./route');
    const { GET: rest } = await import('./[...rest]/route');
    for (const res of [await root(), await rest()]) {
      expect(res.status).toBe(404);
      expect(res.headers.get('content-type')).toMatch(/application\/json/);
      expect(await res.json()).toEqual({ error: 'Not found' });
    }
  });
});
