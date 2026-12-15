import { NextResponse } from 'next/server';
import { zipSync, strToU8 } from 'fflate';
import { getDb } from '@/lib/db/client';
import { createCurriculumExportService, CurriculumExportError } from '@/lib/services/curriculumExportService';
import { adminGuard } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

export async function GET() {
  const admin = await adminGuard('content_admin');
  if (admin instanceof Response) return admin;
  let files: Record<string, Uint8Array>;
  try {
    files = Object.fromEntries(
      createCurriculumExportService(getDb())
        .exportAll()
        .map(({ fileName, seed }) => [fileName, strToU8(`${JSON.stringify(seed, null, 2)}\n`)])
    );
  } catch (err) {
    if (err instanceof CurriculumExportError) return NextResponse.json({ error: err.message }, { status: 409 });
    throw err;
  }
  return new Response(zipSync(files), {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': 'attachment; filename="curriculum-seed.zip"',
    },
  });
}
