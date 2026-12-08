import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getDb } from '@/lib/db/client';
import { createCertificateService } from '@/lib/services/certificateService';

export type CertificateCtx = { params: Promise<{ id: string }> };

export const certificates = () => createCertificateService(getDb());

// S15: the logo PNG written by scripts/build-icons.ts; the certificate still renders without it.
export function readLogoPng(): Buffer | null {
  try {
    return readFileSync(join(/*turbopackIgnore: true*/ process.cwd(), 'public', 'brand', 'logo-certificate.png'));
  } catch (err) {
    console.error('Reading the certificate logo failed:', err);
    return null;
  }
}
