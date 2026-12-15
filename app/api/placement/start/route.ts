import { getDb } from '@/lib/db/client';
import { createPlacementService } from '@/lib/services/placementService';
import { respondWithPlacementErrors } from '../respond';
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

export async function POST() {
  const user = await guardUser();
  if (user instanceof Response) return user;
  return respondWithPlacementErrors(() => createPlacementService(getDb(), { userId: user.id }).start());
}
