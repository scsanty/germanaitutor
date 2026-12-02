// B1: plain DB helpers for level clearing. unlockService uses these instead of examSittingService, which
// itself calls unlockService after a pass (importing it back would be a cycle).
import type Database from 'better-sqlite3';
import { formatId } from '../exam/formats';
import type { CefrLevel, Track } from '../types';

// The track+level's exam is passed when both blocks have a passed sitting (from any of its exams).
export function examPassed(db: Database.Database, track: Track, level: CefrLevel): boolean {
  const row = db
    .prepare("SELECT COUNT(DISTINCT block) AS n FROM exam_sittings WHERE format_id = ? AND status = 'passed'")
    .get(formatId(track, level)) as { n: number };
  return row.n === 2;
}

// Records the clearance once; the first clearing time is kept.
export function recordClearance(db: Database.Database, track: Track, level: CefrLevel, at: Date): void {
  db.prepare('INSERT OR IGNORE INTO level_clearances (track, level, cleared_at) VALUES (?, ?, ?)').run(track, level, at.toISOString());
}

// True when the level is cleared in any track, now or earlier.
export function isClearedInAnyTrack(db: Database.Database, level: CefrLevel): boolean {
  return db.prepare('SELECT 1 FROM level_clearances WHERE level = ?').get(level) !== undefined;
}
