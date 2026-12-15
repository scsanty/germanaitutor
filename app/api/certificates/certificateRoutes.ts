import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getDb } from '@/lib/db/client';
import { createCertificateService } from '@/lib/services/certificateService';

export type CertificateCtx = { params: Promise<{ id: string }> };

// I6: built for the signed-in user (their holder name; Task 7 scopes the certificate rows by user).
export const certificates = (userId: string) => createCertificateService(getDb(), { userId });

// S15: the logo PNG written by scripts/build-icons.ts; the certificate still renders without it.
export function readLogoPng(): Buffer | null {
  try {
    return readFileSync(join(/*turbopackIgnore: true*/ process.cwd(), 'public', 'brand', 'logo-certificate.png'));
  } catch (err) {
    console.error('Reading the certificate logo failed:', err);
    return null;
  }
}
