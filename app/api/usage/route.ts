import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createUsageService } from '@/lib/services/usageService';
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const url = new URL(request.url);
  const connectionId = Number(url.searchParams.get('connectionId'));
  const days = Number(url.searchParams.get('days') ?? '30');
  const service = createUsageService(getDb(), { userId: user.id });
  return NextResponse.json(service.getUsageHistory(connectionId, days));
}
