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
  return NextResponse.json(service.listConnections());
}

export async function POST(request: Request) {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const body = await request.json();
  const service = createProviderService(getDb(), { userId: user.id, keyFilePath: defaultKeyFilePath() });
  const connection = service.createConnection(body);
  return NextResponse.json(connection, { status: 201 });
}
