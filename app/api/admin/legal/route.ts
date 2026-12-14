import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { adminGuard } from '@/lib/auth/routeGuard';
import { LEGAL_KINDS, LEGAL_LOCALES, getLegalText, LegalInputError, saveLegalText } from '@/lib/services/legalService';
import { adminError, readJsonObject } from '../adminResponses';

export const dynamic = 'force-dynamic';

// Owner only. GET → { texts: { privacy: { en, de }, impressum: { en, de } } }: the text shown now, and whether it is
// the Owner's own ({ markdown, custom }). PUT { kind, locale, markdown } saves one of them; an empty text restores the default.
export async function GET() {
  const admin = await adminGuard('owner');
  if (admin instanceof Response) return admin;
  const db = getDb();
  const texts = Object.fromEntries(LEGAL_KINDS.map((k) => [k, Object.fromEntries(LEGAL_LOCALES.map((l) => [l, getLegalText(db, k, l)]))]));
  return NextResponse.json({ texts }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PUT(request: Request) {
  const admin = await adminGuard('owner');
  if (admin instanceof Response) return admin;
  const body = await readJsonObject(request);
  if (!body) return adminError('Send { kind, locale, markdown } as a JSON object', 400);
  try {
    saveLegalText(getDb(), body.kind as never, body.locale as never, body.markdown as string);
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    if (err instanceof LegalInputError) return adminError(err.message, 400);
    throw err;
  }
}
