import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createPlacementService } from '@/lib/services/placementService';
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const service = createPlacementService(getDb(), { userId: user.id });
  return NextResponse.json({ best: service.getBestResult(), questionCount: service.questionCount() });
}
