// @vitest-environment node
import { describe, it, expect, beforeEach } from 'vitest';
import { mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { crc32 } from 'node:zlib';
import { createDbClient } from '@/lib/db/client';
import { getSetting } from '@/lib/services/appSettings';
import { getIssuerKeys, publicIssuerKeys, rotateIssuerKey } from './keys';
import { buildCredential, signCredential, verifyCredentialJwt } from './credential';
import { bakePng, readBakedPng } from './bakePng';

let keyFilePath: string;
beforeEach(() => {
  keyFilePath = join(mkdtempSync(join(tmpdir(), 'badges-')), 'master.key');
});

const input = {
  id: 'c-1',
  level: 'B1' as const,
  holderName: 'Anna Schmidt',
  issuedAt: '2026-12-02T09:00:00.000Z',
  baseUrl: 'https://nadoch.example.ts.net',
  writtenPercent: 72,
  oralPercent: 80,
};

describe('buildCredential', () => {
  it('is an OB 3.0 OpenBadgeCredential without scores', () => {
    const c = buildCredential(input);
    expect(c['@context']).toEqual(['https://www.w3.org/ns/credentials/v2', 'https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.3.json']);
    expect(c.type).toEqual(['VerifiableCredential', 'OpenBadgeCredential']);
    expect(c.id).toBe('https://nadoch.example.ts.net/badges/credentials/c-1');
    expect(c.name).toBe('NaDoch! Sprachnachweis B1');
    expect(c.issuer).toEqual({ id: 'https://nadoch.example.ts.net/badges/issuer', type: ['Profile'], name: 'NaDoch!' });
    expect(c.validFrom).toBe('2026-12-02T09:00:00.000Z');
    expect(c.credentialSubject.type).toEqual(['AchievementSubject']);
    expect(c.credentialSubject.name).toBe('Anna Schmidt');
    expect(c.credentialSubject.achievement).toMatchObject({
      id: 'https://nadoch.example.ts.net/badges/achievements/B1',
      type: ['Achievement'],
      name: 'German B1 (NaDoch! track)',
    });
    expect(c.credentialSubject.achievement.criteria.narrative).toMatch(/NaDoch/);
    expect(JSON.stringify(c)).not.toMatch(/72|80|Percent/);
  });
});

describe('issuer keys', () => {
  it('generates one key on first use, stores the private key encrypted, and reuses it', async () => {
    const db = createDbClient(':memory:');
    const a = await getIssuerKeys(db, { keyFilePath });
    const b = await getIssuerKeys(db, { keyFilePath });
    expect(a.current.kid).toBe('key-1');
    expect(b.current.publicJwk).toEqual(a.current.publicJwk);
    expect(a.current.publicJwk).toEqual({ kty: 'OKP', crv: 'Ed25519', x: expect.any(String) });
    const stored = getSetting(db, 'badge_keys')!;
    expect(stored).not.toContain('"d"');
    expect(JSON.parse(stored).current.privateEnc).toEqual(expect.any(String));
  });

  it('lists no public keys before the first issue, without creating one', () => {
    const db = createDbClient(':memory:');
    expect(publicIssuerKeys(db)).toEqual([]);
    expect(getSetting(db, 'badge_keys')).toBeNull();
  });

  it('refuses a corrupt key store instead of replacing it', async () => {
    const db = createDbClient(':memory:');
    db.prepare("INSERT INTO app_settings (key, value) VALUES ('badge_keys', 'nope')").run();
    await expect(getIssuerKeys(db, { keyFilePath })).rejects.toThrow();
    expect(getSetting(db, 'badge_keys')).toBe('nope');
  });
});

describe('signCredential and verifyCredentialJwt', () => {
  it('round-trips with an EdDSA vc+jwt header and the issuer kid', async () => {
    const db = createDbClient(':memory:');
    const jwt = await signCredential(db, buildCredential(input), { keyFilePath });
    const header = JSON.parse(Buffer.from(jwt.split('.')[0], 'base64url').toString());
    expect(header).toEqual({ alg: 'EdDSA', typ: 'vc+jwt', kid: 'https://nadoch.example.ts.net/badges/issuer#key-1' });
    const result = await verifyCredentialJwt(db, jwt);
    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.credential.credentialSubject.name).toBe('Anna Schmidt');
    expect(result.credential).toMatchObject({
      iss: 'https://nadoch.example.ts.net/badges/issuer',
      jti: 'https://nadoch.example.ts.net/badges/credentials/c-1',
      nbf: Date.parse(input.issuedAt) / 1000,
    });
  });

  it('rejects a tampered payload and garbage', async () => {
    const db = createDbClient(':memory:');
    const jwt = await signCredential(db, buildCredential(input), { keyFilePath });
    const [h, p, s] = jwt.split('.');
    const payload = JSON.parse(Buffer.from(p, 'base64url').toString());
    payload.credentialSubject.name = 'Mallory';
    const tampered = [h, Buffer.from(JSON.stringify(payload)).toString('base64url'), s].join('.');
    expect(await verifyCredentialJwt(db, tampered)).toEqual({ valid: false });
    expect(await verifyCredentialJwt(db, 'not.a.jwt')).toEqual({ valid: false });
    expect(await verifyCredentialJwt(db, '')).toEqual({ valid: false });
  });

  it('keeps old credentials valid after a key rotation, and signs new ones with the new key', async () => {
    const db = createDbClient(':memory:');
    const old = await signCredential(db, buildCredential(input), { keyFilePath });
    const rotated = await rotateIssuerKey(db, { keyFilePath });
    expect(rotated.current.kid).toBe('key-2');
    expect(rotated.previous.map((k) => k.kid)).toEqual(['key-1']);
    expect(publicIssuerKeys(db).map((k) => k.kid)).toEqual(['key-2', 'key-1']);
    expect((await verifyCredentialJwt(db, old)).valid).toBe(true);
    const fresh = await signCredential(db, buildCredential(input), { keyFilePath });
    expect(JSON.parse(Buffer.from(fresh.split('.')[0], 'base64url').toString()).kid).toMatch(/#key-2$/);
    expect((await verifyCredentialJwt(db, fresh)).valid).toBe(true);
  });

  it('rejects a credential signed by another issuer', async () => {
    const mine = createDbClient(':memory:');
    const other = createDbClient(':memory:');
    const otherKeys = join(mkdtempSync(join(tmpdir(), 'badges-')), 'master.key');
    const foreign = await signCredential(other, buildCredential(input), { keyFilePath: otherKeys });
    await getIssuerKeys(mine, { keyFilePath });
    expect(await verifyCredentialJwt(mine, foreign)).toEqual({ valid: false });
  });
});

describe('bakePng and readBakedPng', () => {
  const badge = readFileSync(join(process.cwd(), 'public', 'brand', 'badge.png'));

  it('inserts an openbadgecredential iTXt chunk before IEND and reads it back', () => {
    const baked = bakePng(badge, 'header.payload.signature');
    expect(baked.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    expect(baked.subarray(-8, -4).toString('latin1')).toBe('IEND');
    expect(readBakedPng(baked)).toBe('header.payload.signature');
    expect(readBakedPng(badge)).toBeNull();
    expect(baked.length).toBeGreaterThan(badge.length);
  });

  it('writes a chunk with the correct CRC', () => {
    const baked = bakePng(badge, 'jwt');
    const at = baked.indexOf(Buffer.from('iTXt', 'latin1'));
    const length = baked.readUInt32BE(at - 4);
    const data = baked.subarray(at + 4, at + 4 + length);
    expect(data.toString('latin1')).toBe('openbadgecredential\0\0\0\0\0jwt');
    const crc = baked.readUInt32BE(at + 4 + length);
    expect(crc).toBe(crc32(baked.subarray(at, at + 4 + length)));
  });

  it('refuses something that is not a PNG', () => {
    expect(() => bakePng(Buffer.from('hello'), 'jwt')).toThrow();
  });
});
