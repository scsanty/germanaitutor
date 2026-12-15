import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createProgressService } from '@/lib/services/progressService';
import { localDate } from '@/lib/tutoring/dates';
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

// The review badge: reviews still to do today (already capped by the daily limit).
export async function GET() {
  const user = await guardUser();
  if (user instanceof Response) return user;
  return NextResponse.json({ due: (await createProgressService(getDb(), { userId: user.id }).getDailyQueue(localDate())).items.length });
}
