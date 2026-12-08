// Server-only. The Open Badge issuer's Ed25519 keys (spec: Certificate and Open Badge, Keys). Generated on first
// use; the private JWK is stored encrypted with the master key in app_settings.badge_keys and is never returned
// to a route. Rotation keeps the old public keys so old credentials keep verifying (Review Focus 5).
import { exportJWK, generateKeyPair, importJWK, type CryptoKey, type JWK } from 'jose';
import type Database from 'better-sqlite3';
import { decrypt, encrypt } from '../crypto/encrypt';
import { loadOrCreateMasterKey } from '../crypto/keyfile';
import { getSetting, setSetting } from '../services/appSettings';

const SETTING = 'badge_keys';

export interface KeyDeps {
  keyFilePath?: string; // S22: tests inject a temp master key, never ~/.germanaitutor
}

// The public half of a key. `kid` is the fragment ("key-<n>"): the full kid is `<issuer id>#key-<n>` (S17),
// composed with the base URL at use, so a later base URL change doesn't orphan the stored keys.
export interface PublicIssuerKey {
  kid: string;
  publicJwk: JWK;
}

export interface IssuerKeys {
  current: PublicIssuerKey & { privateKey: CryptoKey };
  previous: PublicIssuerKey[];
}

interface Stored {
  current: PublicIssuerKey & { privateEnc: string };
  previous: PublicIssuerKey[];
}

// Only the fields of an Ed25519 public JWK: never anything else from storage.
const publicOnly = (jwk: JWK): JWK => ({ kty: jwk.kty, crv: jwk.crv, x: jwk.x });

// A corrupt store throws rather than being replaced: replacing it would silently invalidate every credential.
function readStored(db: Database.Database): Stored | null {
  const raw = getSetting(db, SETTING);
  if (raw === null) return null;
  const stored = JSON.parse(raw) as Stored;
  if (!stored?.current?.privateEnc || !stored.current.publicJwk || !Array.isArray(stored.previous)) {
    throw new Error('The badge key store is malformed');
  }
  return stored;
}

async function newKey(kid: string, masterKey: Buffer): Promise<Stored['current']> {
  const { privateKey, publicKey } = await generateKeyPair('EdDSA', { crv: 'Ed25519', extractable: true });
  const privateJwk = await exportJWK(privateKey);
  return { kid, privateEnc: encrypt(JSON.stringify(privateJwk), masterKey), publicJwk: publicOnly(await exportJWK(publicKey)) };
}

async function unlock(stored: Stored, masterKey: Buffer): Promise<IssuerKeys> {
  const privateJwk = JSON.parse(decrypt(stored.current.privateEnc, masterKey)) as JWK;
  const privateKey = (await importJWK(privateJwk, 'EdDSA')) as CryptoKey;
  return {
    current: { kid: stored.current.kid, publicJwk: publicOnly(stored.current.publicJwk), privateKey },
    previous: stored.previous.map((k) => ({ kid: k.kid, publicJwk: publicOnly(k.publicJwk) })),
  };
}

// The signing keys, generating the first key pair on first use.
export async function getIssuerKeys(db: Database.Database, deps: KeyDeps = {}): Promise<IssuerKeys> {
  const masterKey = loadOrCreateMasterKey(deps.keyFilePath);
  const existing = readStored(db);
  if (existing) return unlock(existing, masterKey);
  const current = await newKey('key-1', masterKey);
  // Generation is async: a concurrent first issue may have stored a key meanwhile, and the first one stays.
  const stored = db.transaction((): Stored => {
    const raced = readStored(db);
    if (raced) return raced;
    const fresh: Stored = { current, previous: [] };
    setSetting(db, SETTING, JSON.stringify(fresh));
    return fresh;
  })();
  return unlock(stored, masterKey);
}

// Moves the current key into the history and signs from now on with a new one. Nothing is re-signed.
export async function rotateIssuerKey(db: Database.Database, deps: KeyDeps = {}): Promise<IssuerKeys> {
  const masterKey = loadOrCreateMasterKey(deps.keyFilePath);
  const before = readStored(db);
  if (!before) return getIssuerKeys(db, deps);
  const n = before.previous.length + 2;
  const current = await newKey(`key-${n}`, masterKey);
  const stored = db.transaction((): Stored => {
    const now = readStored(db)!;
    const next: Stored = {
      current: now.current.kid === before.current.kid ? current : now.current,
      previous:
        now.current.kid === before.current.kid
          ? [{ kid: now.current.kid, publicJwk: publicOnly(now.current.publicJwk) }, ...now.previous]
          : now.previous,
    };
    setSetting(db, SETTING, JSON.stringify(next));
    return next;
  })();
  return unlock(stored, masterKey);
}

// The public keys, current first, for the issuer profile and verification. Never creates a key or needs the
// master key, so the public routes can't touch the private key.
export function publicIssuerKeys(db: Database.Database): PublicIssuerKey[] {
  const stored = readStored(db);
  if (!stored) return [];
  return [stored.current, ...stored.previous].map((k) => ({ kid: k.kid, publicJwk: publicOnly(k.publicJwk) }));
}
