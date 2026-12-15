import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { examHistory } from '@/lib/levelExam/examHistory';
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

export type { ExamHistoryCertificate, ExamHistorySitting } from '@/lib/levelExam/examHistory';

// Profile → Exams: the signed-in user's own sittings, certificates and issuable levels (lib/levelExam/examHistory).
export async function GET() {
  const user = await guardUser();
  if (user instanceof Response) return user;
  return NextResponse.json(examHistory(getDb(), user.id));
}
