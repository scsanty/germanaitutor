import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createPlacementService } from '@/lib/services/placementService';
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

export async function POST() {
  const user = await guardUser();
  if (user instanceof Response) return user;
  return NextResponse.json(createPlacementService(getDb(), { userId: user.id }).skip());
}
