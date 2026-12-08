import { issuerProfile } from '@/lib/badges/credential';
import { publicIssuerKeys } from '@/lib/badges/keys';
import { baseUrl, db, json } from '../badgeRoutes';

export const dynamic = 'force-dynamic';

// The issuer Profile with the current and previous public keys. Read-only: it never creates a key.
export async function GET(): Promise<Response> {
  try {
    return json(issuerProfile(baseUrl(), publicIssuerKeys(db())));
  } catch (err) {
    console.error('Reading the badge issuer failed:', err);
    return json({ error: 'Unavailable' }, 503);
  }
}
