import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { defaultKeyFilePath } from '@/lib/crypto/keyfile';
import { createProviderService } from '@/lib/services/providerService';
import { guardUser } from '@/lib/auth/routeGuard';

export async function POST(_request: Request, props: { params: Promise<{ id: string }> }) {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const params = await props.params;
  const service = createProviderService(getDb(), { userId: user.id, keyFilePath: defaultKeyFilePath() });
  const id = Number(params.id);
  // Another user's connection reads as missing (B3: 404, never 403).
  if (!service.getConnection(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const result = await service.testConnection(id);
  return NextResponse.json(result);
}
