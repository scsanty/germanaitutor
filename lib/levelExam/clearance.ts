// B1: plain DB helpers for level clearing. unlockService uses these instead of examSittingService, which
// itself calls unlockService after a pass (importing it back would be a cycle).
// Task 7 (B2): every helper takes the user right after `db`; clearances and passes are the user's own.
import type Database from 'better-sqlite3';
import { formatId } from '../exam/formats';
import type { CefrLevel, Track } from '../types';

// The track+level's exam is passed when both blocks have a passed sitting of this user (from any of its exams).
export function examPassed(db: Database.Database, userId: string, track: Track, level: CefrLevel): boolean {
  const row = db
    .prepare("SELECT COUNT(DISTINCT block) AS n FROM exam_sittings WHERE user_id = ? AND format_id = ? AND status = 'passed'")
    .get(userId, formatId(track, level)) as { n: number };
  return row.n === 2;
}

// Records the user's clearance once; the first clearing time is kept.
export function recordClearance(db: Database.Database, userId: string, track: Track, level: CefrLevel, at: Date): void {
  db.prepare('INSERT OR IGNORE INTO level_clearances (user_id, track, level, cleared_at) VALUES (?, ?, ?, ?)').run(userId, track, level, at.toISOString());
}

// True when the user has cleared the level in any track, now or earlier.
export function isClearedInAnyTrack(db: Database.Database, userId: string, level: CefrLevel): boolean {
  return db.prepare('SELECT 1 FROM level_clearances WHERE user_id = ? AND level = ?').get(userId, level) !== undefined;
}
