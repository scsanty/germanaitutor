// Server-only. The NaDoch! Open Badge 3.0 credential (spec: Certificate and Open Badge; S17), signed as a JWT VC
// (EdDSA, Ed25519). It carries the holder, level and date only: no scores and no internal ids beyond its own.
import { decodeProtectedHeader, importJWK, jwtVerify, SignJWT } from 'jose';
import type Database from 'better-sqlite3';
import type { CredentialInput } from '../services/certificateService';
import type { CefrLevel } from '../types';
import { MOCK_NOTICE, certificateTitle } from '../certificates/certificateText';
import { getIssuerKeys, publicIssuerKeys, type KeyDeps, type PublicIssuerKey } from './keys';

export const CONTEXTS = ['https://www.w3.org/ns/credentials/v2', 'https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.3.json'];

export const issuerId = (baseUrl: string) => `${baseUrl}/badges/issuer`;
export const achievementId = (baseUrl: string, level: CefrLevel) => `${baseUrl}/badges/achievements/${level}`;
export const credentialId = (baseUrl: string, id: string) => `${baseUrl}/badges/credentials/${id}`;
const fullKid = (issuer: string, kid: string) => `${issuer}#${kid}`;

export interface Achievement {
  id: string;
  type: ['Achievement'];
  name: string;
  description: string;
  criteria: { narrative: string };
}

export interface OpenBadgeCredential {
  '@context': string[];
  id: string;
  type: ['VerifiableCredential', 'OpenBadgeCredential'];
  name: string;
  issuer: { id: string; type: ['Profile']; name: 'NaDoch!' };
  validFrom: string;
  credentialSubject: { type: ['AchievementSubject']; name: string; achievement: Achievement };
}

// A verified credential: the signed payload, with the JWT claims next to the credential fields.
export type VerifiedCredential = OpenBadgeCredential & { iss?: string; jti?: string; nbf?: number };

export function buildAchievement(baseUrl: string, level: CefrLevel): Achievement {
  return {
    id: achievementId(baseUrl, level),
    type: ['Achievement'],
    name: `German ${level} (NaDoch! track)`,
    description: `German at level ${level} of the Common European Framework of Reference, shown in a NaDoch! mock exam. ${MOCK_NOTICE}.`,
    criteria: {
      narrative: `Pass both the written and the oral block of the NaDoch! level exam ${level}, each with at least the required share of points.`,
    },
  };
}

export function buildCredential(input: CredentialInput): OpenBadgeCredential {
  return {
    '@context': CONTEXTS,
    id: credentialId(input.baseUrl, input.id),
    type: ['VerifiableCredential', 'OpenBadgeCredential'],
    name: certificateTitle(input.level),
    issuer: { id: issuerId(input.baseUrl), type: ['Profile'], name: 'NaDoch!' },
    validFrom: input.issuedAt,
    credentialSubject: { type: ['AchievementSubject'], name: input.holderName, achievement: buildAchievement(input.baseUrl, input.level) },
  };
}

// The issuer profile, listing the current and previous public keys (S17: each id is a JWT kid).
export function issuerProfile(baseUrl: string, keys: PublicIssuerKey[]) {
  const id = issuerId(baseUrl);
  return {
    '@context': CONTEXTS,
    id,
    type: ['Profile'],
    name: 'NaDoch!',
    url: baseUrl,
    description: MOCK_NOTICE,
    verificationMethod: keys.map((k) => ({ id: fullKid(id, k.kid), type: 'JsonWebKey', controller: id, publicKeyJwk: k.publicJwk })),
  };
}

// A compact JWS: header { alg: EdDSA, typ: vc+jwt, kid }; payload = the credential plus iss, jti and nbf (S17).
export async function signCredential(db: Database.Database, credential: OpenBadgeCredential, deps: KeyDeps = {}): Promise<string> {
  const keys = await getIssuerKeys(db, deps);
  return new SignJWT({ ...credential })
    .setProtectedHeader({ alg: 'EdDSA', typ: 'vc+jwt', kid: fullKid(credential.issuer.id, keys.current.kid) })
    .setIssuer(credential.issuer.id)
    .setJti(credential.id)
    .setNotBefore(Math.floor(Date.parse(credential.validFrom) / 1000))
    .sign(keys.current.privateKey);
}

const MAX_JWT_LENGTH = 16_384;
const kidFragment = (kid: unknown) => (typeof kid === 'string' ? kid.slice(kid.lastIndexOf('#') + 1) : null);

// Tries the key named by the kid first, then every other known key (S17). Anything wrong is just "not valid".
export async function verifyCredentialJwt(
  db: Database.Database,
  jwt: string
): Promise<{ valid: true; credential: VerifiedCredential } | { valid: false }> {
  if (typeof jwt !== 'string' || jwt.length === 0 || jwt.length > MAX_JWT_LENGTH) return { valid: false };
  let named: string | null;
  try {
    named = kidFragment(decodeProtectedHeader(jwt).kid);
  } catch {
    return { valid: false };
  }
  const keys = publicIssuerKeys(db);
  const ordered = [...keys.filter((k) => k.kid === named), ...keys.filter((k) => k.kid !== named)];
  for (const key of ordered) {
    try {
      const publicKey = await importJWK(key.publicJwk, 'EdDSA');
      const { payload } = await jwtVerify(jwt, publicKey, { algorithms: ['EdDSA'], typ: 'vc+jwt' });
      const credential = payload as unknown as VerifiedCredential;
      if (!Array.isArray(credential.type) || !credential.type.includes('OpenBadgeCredential')) return { valid: false };
      return { valid: true, credential };
    } catch {
      // Not this key: try the next.
    }
  }
  return { valid: false };
}
