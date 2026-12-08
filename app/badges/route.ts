import { notFound } from './badgeRoutes';

export const dynamic = 'force-dynamic';

// /badges itself has nothing to serve. Without this route, Next's not-found page would render inside the private
// app's root layout to Funnel visitors (B4).
export async function GET(): Promise<Response> {
  return notFound();
}
