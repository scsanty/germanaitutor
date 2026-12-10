import { NextResponse } from 'next/server';
import { ExamError } from '@/lib/levelExam/examError';
import { isCefrLevel } from '@/lib/tutoring/levels';
import { badRequest, readBody, respond } from '../level-exam/respond';
import { certificates } from './certificateRoutes';
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

// S14: issues the certificate of a NaDoch level passed in both blocks whose earlier issue failed (no row).
export async function POST(request: Request): Promise<NextResponse> {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const body = await readBody(request);
  const level = body?.level;
  if (!isCefrLevel(level)) return badRequest('level must be one of A1, A2, B1, B2, C1');
  return respond(async () => {
    const cert = await certificates(user.id).issueIfEligible('generic', level);
    if (!cert) throw new ExamError('Both blocks of the NaDoch exam at this level must be passed first', 'bad_request');
    return { id: cert.id, level: cert.level, holderName: cert.holderName, issuedAt: cert.issuedAt };
  });
}
