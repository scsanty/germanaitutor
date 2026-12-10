import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createProfileService } from '@/lib/services/profileService';
import { createProgressService } from '@/lib/services/progressService';
import { createUnlockService } from '@/lib/services/unlockService';
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const db = getDb();
  // M-3: an admin edit (delete, move to Unsorted, a new concept link) can finish the active
  // level without any new completion being recorded, since the level-finished check normally
  // only runs from `recordAttempt`. Run it here too — idempotent, and cheap enough for a GET.
  // B1: the check clears a level only when its lessons are done AND its exam is passed.
  // progressService can't call unlockService itself: unlockService already imports
  // progressService, and a call back the other way would be a cycle.
  createUnlockService(db, { userId: user.id }).checkLevelFinishedAfterCompletion(createProfileService(db, { userId: user.id }).getProfile().activeLevel);
  return NextResponse.json(createProgressService(db, { userId: user.id }).getTree());
}
