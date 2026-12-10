// Profile → Exams (B2, Task 7: the history route's SQL moved here). The user's own sittings and certificates only.
import type Database from 'better-sqlite3';
import { readFormat } from '../exam/formats';
import { createCertificateService } from '../services/certificateService';
import type { CefrLevel, Track } from '../types';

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
export type ExamHistory = { sittings: ExamHistorySitting[]; certificates: ExamHistoryCertificate[]; issuable: CefrLevel[] };

// Every sitting of the user, newest first, their NaDoch certificates, and the NaDoch levels passed in both blocks
// whose certificate is missing because signing failed (S14: Profile offers to issue them).
export function examHistory(db: Database.Database, userId: string): ExamHistory {
  const rows = db
    .prepare('SELECT id, format_id, block, status, started_at, score, max_score FROM exam_sittings WHERE user_id = ? ORDER BY started_at DESC, id DESC')
    .all(userId) as {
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
  const service = createCertificateService(db, { userId });
  const certificates = service
    .mine()
    .map((c): ExamHistoryCertificate => ({ id: c.id, level: c.level, holderName: c.holderName, issuedAt: c.issuedAt, writtenPercent: c.writtenPercent, oralPercent: c.oralPercent }));
  return { sittings, certificates, issuable: service.issuable() };
}
