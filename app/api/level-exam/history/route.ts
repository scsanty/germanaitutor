import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { readFormat } from '@/lib/exam/formats';
import { createCertificateService } from '@/lib/services/certificateService';
import type { CefrLevel, Track } from '@/lib/types';
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

export type ExamHistorySitting = {
  id: number;
  track: Track;
  level: CefrLevel;
  block: 'written' | 'oral';
  status: string;
  date: string;
  score: number | null;
  maxScore: number | null;
};
export type ExamHistoryCertificate = { id: string; level: CefrLevel; holderName: string; issuedAt: string; writtenPercent: number; oralPercent: number };

// Profile → Exams: every sitting, newest first, the NaDoch certificates, and the NaDoch levels passed in both
// blocks whose certificate is missing because signing failed (S14: Profile offers to issue them).
export async function GET() {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const db = getDb();
  // Task 5 (plan-7 carry): the user's own sittings and certificates only (Task 7 moves this SQL into a service).
  const rows = db.prepare('SELECT id, format_id, block, status, started_at, score, max_score FROM exam_sittings WHERE user_id = ? ORDER BY started_at DESC, id DESC').all(user.id) as {
    id: number;
    format_id: string;
    block: 'written' | 'oral';
    status: string;
    started_at: string;
    score: number | null;
    max_score: number | null;
  }[];
  const sittings: ExamHistorySitting[] = [];
  for (const r of rows) {
    const format = readFormat(r.format_id);
    if (!format) continue;
    sittings.push({ id: r.id, track: format.track, level: format.level, block: r.block, status: r.status, date: r.started_at.slice(0, 10), score: r.score, maxScore: r.max_score });
  }
  const certificates = (
    db.prepare('SELECT id, level, holder_name, issued_at, written_percent, oral_percent FROM certificates WHERE user_id = ? ORDER BY issued_at DESC').all(user.id) as {
      id: string;
      level: CefrLevel;
      holder_name: string;
      issued_at: string;
      written_percent: number;
      oral_percent: number;
    }[]
  ).map((c): ExamHistoryCertificate => ({ id: c.id, level: c.level, holderName: c.holder_name, issuedAt: c.issued_at, writtenPercent: c.written_percent, oralPercent: c.oral_percent }));
  return NextResponse.json({ sittings, certificates, issuable: createCertificateService(db, { userId: user.id }).issuable() });
}
