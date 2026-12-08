// Shared by the public /badges/* route handlers (spec: read-only, no session; B4: no page components, since the
// Funnel exposes only /badges and a page would need the app's /_next assets and layout).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getDb } from '@/lib/db/client';
import { publicBaseUrl } from '@/lib/services/certificateService';
import type { Certificate } from '@/lib/certificates/certificateText';

export const db = () => getDb();
export const baseUrl = () => publicBaseUrl(getDb());

// Certificate ids are UUIDs; anything outside this shape is unknown without touching the database.
const ID = /^[A-Za-z0-9-]{1,64}$/;
export const isCertificateId = (id: string) => ID.test(id);

// Only the columns a public route may use: never the scores.
export function storedCredential(id: string): Pick<Certificate, 'id' | 'credentialJwt'> | null {
  if (!isCertificateId(id)) return null;
  const row = getDb().prepare('SELECT id, credential_jwt FROM certificates WHERE id = ?').get(id) as
    | { id: string; credential_jwt: string }
    | undefined;
  return row ? { id: row.id, credentialJwt: row.credential_jwt } : null;
}

// S16/N5: the one 512 px badge image for every level, written by scripts/build-icons.ts.
export function readBadgePng(): Buffer {
  return readFileSync(join(/*turbopackIgnore: true*/ process.cwd(), 'public', 'brand', 'badge.png'));
}

const NO_STORE = { 'Cache-Control': 'no-store' };

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...NO_STORE } });

export const notFound = () => json({ error: 'Not found' }, 404);

export function publicHeaders(contentType: string): Record<string, string> {
  return { 'Content-Type': contentType, ...NO_STORE };
}
