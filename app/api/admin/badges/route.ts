import { NextResponse } from 'next/server';
import { calculateJwkThumbprint } from 'jose';
import type Database from 'better-sqlite3';
import { getDb } from '@/lib/db/client';
import { publicIssuerKeys, rotateIssuerKey } from '@/lib/badges/keys';
import { deleteSetting, getSetting, setSetting } from '@/lib/services/appSettings';
import { publicBaseUrl } from '@/lib/services/certificateService';
import { adminError, readJsonObject } from '../adminResponses';
import { adminGuard } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

const SETTING = 'public_base_url';

// The admin's badge settings. Only public key material leaves the server: the fingerprint is the RFC 7638
// SHA-256 thumbprint of the current public JWK (preflight 8 → 9). Reading never creates a key.
async function settings(db: Database.Database) {
  const keys = publicIssuerKeys(db);
  const current = keys[0];
  return {
    publicBaseUrl: getSetting(db, SETTING),
    effectiveBaseUrl: publicBaseUrl(db),
    key: current ? { kid: current.kid, fingerprint: await calculateJwkThumbprint(current.publicJwk, 'sha256') } : null,
    previousKeys: Math.max(keys.length - 1, 0),
  };
}

// An http(s) origin with an optional path, no query or fragment; stored without a trailing slash.
function normalisedBaseUrl(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if ((url.protocol !== 'https:' && url.protocol !== 'http:') || url.search || url.hash || value.includes('?') || value.includes('#')) return null;
  return `${url.origin}${url.pathname}`.replace(/\/+$/, '');
}

export async function GET() {
  const admin = await adminGuard('owner');
  if (admin instanceof Response) return admin;
  return NextResponse.json(await settings(getDb()));
}

// PUT { publicBaseUrl } → the settings. An empty value clears it (certificates fall back to the local URL).
export async function PUT(request: Request) {
  const admin = await adminGuard('owner');
  if (admin instanceof Response) return admin;
  const value = (await readJsonObject(request))?.publicBaseUrl;
  if (typeof value !== 'string') return adminError('Send { publicBaseUrl } as an http(s) URL', 400);
  const db = getDb();
  const trimmed = value.trim();
  if (!trimmed) deleteSetting(db, SETTING);
  else {
    const url = normalisedBaseUrl(trimmed);
    if (!url) return adminError('The public base URL must be an http(s) URL without a query or fragment', 400);
    setSetting(db, SETTING, url);
  }
  return NextResponse.json(await settings(db));
}

// POST { rotate: true } → the settings with the new key. The page confirms first; nothing is re-signed, and old
// credentials keep verifying against the key history.
export async function POST(request: Request) {
  const admin = await adminGuard('owner');
  if (admin instanceof Response) return admin;
  if ((await readJsonObject(request))?.rotate !== true) return adminError('Send { rotate: true } to rotate the key', 400);
  const db = getDb();
  await rotateIssuerKey(db);
  return NextResponse.json(await settings(db));
}
