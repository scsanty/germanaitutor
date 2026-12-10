import { getDb } from '@/lib/db/client';
import { createFreestyleService } from '@/lib/services/freestyleService';
import { respond } from '../../respond';
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

export async function POST() {
  const user = await guardUser();
  if (user instanceof Response) return user;
  return respond(() => createFreestyleService(getDb(), { userId: user.id }).newArticle());
}
