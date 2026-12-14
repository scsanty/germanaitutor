import { NextResponse } from 'next/server';
import { guardUser } from '@/lib/auth/routeGuard';
import { getDb } from '@/lib/db/client';
import { exportUserData } from '@/lib/services/personalExport';

export const dynamic = 'force-dynamic';

// GET → the signed-in user's personal export (spec: Data rights; preflight S15): a zip of their own rows only, one
// JSON file per per-user table plus README.txt (lib/services/personalExport.ts). The session decides whose data it is.
export async function GET() {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const zip = exportUserData(getDb(), user.id);
  const day = new Date().toISOString().slice(0, 10);
  return new NextResponse(zip as BodyInit, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="nadoch-my-data-${day}.zip"`,
      'Cache-Control': 'no-store',
    },
  });
}
