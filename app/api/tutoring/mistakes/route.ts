import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createErrorLogService } from '@/lib/services/errorLogService';
import { createProfileService } from '@/lib/services/profileService';

export type { TopMistakeItem } from '@/lib/services/errorLogService';

export const dynamic = 'force-dynamic';

// Top 5 error-log categories of the last 30 days, each with a matching grammar lesson in the active track and level.
export async function GET() {
  const db = getDb();
  const { activeTrack, activeLevel, uiLanguage } = createProfileService(db).getProfile();
  const items = createErrorLogService(db).topMistakeItems({ track: activeTrack, level: activeLevel, language: uiLanguage });
  return NextResponse.json({ items });
}
