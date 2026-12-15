import { Readable } from 'node:stream';
import { NextResponse } from 'next/server';
import { BackupTooLargeError, createBackupStream } from '@/lib/services/backupService';
import { getDb, getDbPath } from '@/lib/db/client';
import { defaultKeyFilePath, loadOrCreateMasterKey } from '@/lib/crypto/keyfile';
import { audioDir } from '@/lib/audio/audioStore';
import { adminGuard } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

export async function GET() {
  const admin = await adminGuard('owner');
  if (admin instanceof Response) return admin;
  // The DB runs in WAL mode, so committed writes may still live only in the
  // `-wal` sidecar file. Fold them into `app.db` before snapshotting the file,
  // otherwise the archive can be stale (or empty).
  getDb().pragma('wal_checkpoint(TRUNCATE)');
  // A fresh install has no master key until something is encrypted; the archive always carries one (Task 1 carry:
  // this answered 500 before).
  loadOrCreateMasterKey();
  // Review Focus 5: the gzip stream goes straight to the response, so the archive (with every
  // audio file) is never held whole in memory.
  let archive: Readable;
  try {
    archive = createBackupStream(getDbPath(), defaultKeyFilePath(), audioDir());
  } catch (error) {
    if (error instanceof BackupTooLargeError) return NextResponse.json({ error: error.message }, { status: 413 });
    throw error;
  }
  return new NextResponse(Readable.toWeb(archive) as ReadableStream<Uint8Array>, {
    headers: {
      'Content-Type': 'application/gzip',
      'Content-Disposition': 'attachment; filename="germanaitutor-backup.gaitbackup"',
    },
  });
}
