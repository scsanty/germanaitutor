import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { readFormat } from '@/lib/exam/formats';
import type { CefrLevel, Track } from '@/lib/types';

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
export type ExamHistoryCertificate = { id: string; level: CefrLevel; issuedAt: string; writtenPercent: number; oralPercent: number };

// Profile → Exams: every sitting, newest first, and the NaDoch certificates.
export async function GET() {
  const db = getDb();
  const rows = db.prepare('SELECT id, format_id, block, status, started_at, score, max_score FROM exam_sittings ORDER BY started_at DESC, id DESC').all() as {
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
    db.prepare('SELECT id, level, issued_at, written_percent, oral_percent FROM certificates ORDER BY issued_at DESC').all() as {
      id: string;
      level: CefrLevel;
      issued_at: string;
      written_percent: number;
      oral_percent: number;
    }[]
  ).map((c): ExamHistoryCertificate => ({ id: c.id, level: c.level, issuedAt: c.issued_at, writtenPercent: c.written_percent, oralPercent: c.oral_percent }));
  return NextResponse.json({ sittings, certificates });
}
