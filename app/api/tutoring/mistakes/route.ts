import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createErrorLogService } from '@/lib/services/errorLogService';
import { createProfileService } from '@/lib/services/profileService';
import { guardUser } from '@/lib/auth/routeGuard';

export type { TopMistakeItem } from '@/lib/services/errorLogService';

export const dynamic = 'force-dynamic';

// Top 5 error-log categories of the last 30 days, each with a matching grammar lesson in the active track and level.
export async function GET() {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const db = getDb();
  const { activeTrack, activeLevel, uiLanguage } = createProfileService(db, { userId: user.id }).getProfile();
  const items = createErrorLogService(db, { userId: user.id }).topMistakeItems({ track: activeTrack, level: activeLevel, language: uiLanguage });
  return NextResponse.json({ items });
}
