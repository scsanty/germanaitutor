import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createDeckService } from '@/lib/services/deckService';
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await guardUser();
  if (user instanceof Response) return user;
  return NextResponse.json(createDeckService(getDb(), { userId: user.id }).getDeck());
}
