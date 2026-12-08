import { notFound } from '../badgeRoutes';

export const dynamic = 'force-dynamic';

// Any unmatched /badges/* path is the same JSON 404 as the other badge routes, never the app's not-found page
// inside the root layout (B4). The static badge routes take priority over this catch-all.
export async function GET(): Promise<Response> {
  return notFound();
}
