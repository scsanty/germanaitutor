import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createDeckService } from '@/lib/services/deckService';
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

// The deck badge: cards still to review today (already capped by the deck review limit).
export async function GET() {
  const user = await guardUser();
  if (user instanceof Response) return user;
  return NextResponse.json({ due: createDeckService(getDb(), { userId: user.id }).dueCount() });
}
