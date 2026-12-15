import { NextResponse } from 'next/server';
import { unlinkSync, existsSync } from 'node:fs';
import { getDb, getDbPath, closeDb } from '@/lib/db/client';
import { defaultKeyFilePath } from '@/lib/crypto/keyfile';
import { loadBundledSeeds } from '@/lib/services/bundledSeeds';
import { adminGuard } from '@/lib/auth/routeGuard';
import { regenerateSetupCode } from '@/lib/auth/setupCode';

export async function POST() {
  const admin = await adminGuard('owner');
  if (admin instanceof Response) return admin;
  closeDb();
  const dbPath = getDbPath();
  for (const path of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`, defaultKeyFilePath()]) {
    if (existsSync(path)) unlinkSync(path);
  }
  // The fresh DB has empty curriculum and placement tables; reload the bundled
  // seeds now instead of leaving that to the next server restart (I-1).
  const db = getDb();
  loadBundledSeeds(db);
  // Final review I1: no account exists now, so /setup needs a fresh setup code (logged, and in <data dir>/setup-code).
  regenerateSetupCode(db);
  return NextResponse.json({ ok: true });
}
