import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { defaultKeyFilePath } from '@/lib/crypto/keyfile';
import { createProviderService } from '@/lib/services/providerService';
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const service = createProviderService(getDb(), { userId: user.id, keyFilePath: defaultKeyFilePath() });
  return NextResponse.json(service.getActiveConnection());
}

export async function PUT(request: Request) {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const { id } = await request.json();
  const service = createProviderService(getDb(), { userId: user.id, keyFilePath: defaultKeyFilePath() });
  // Only the user's own connection can be made active; another user's id reads as missing (B3).
  if (typeof id !== 'number' || !service.getConnection(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  service.setActiveConnection(id);
  return NextResponse.json(service.getActiveConnection());
}
