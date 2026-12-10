import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createDashboardService } from '@/lib/services/dashboardService';
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await guardUser();
  if (user instanceof Response) return user;
  return NextResponse.json(await createDashboardService(getDb(), { userId: user.id }).getDashboard());
}
