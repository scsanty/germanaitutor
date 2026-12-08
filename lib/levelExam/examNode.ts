// S20: the exam node of one track+level, read straight from the database so the tree (Task 4) and the sitting
// service share it without importing each other. Calls the pure examNodeState.
import type Database from 'better-sqlite3';
import { formatId } from '../exam/formats';
import { loadLevelGating, type LevelGating } from '../services/levelGating';
import type { CefrLevel, Track } from '../types';
import { examNodeState, type BlockId, type ExamNodeState, type SittingStatus, type SittingSummary } from './rules';

// S19: every ranked milestone is complete; a level with no ranked milestones stays locked.
export function milestonesComplete(gating: LevelGating): boolean {
  return gating.milestones.length > 0 && gating.milestones.every((m) => gating.states.get(m.id) === 'complete');
}

export function sittingSummaries(db: Database.Database, format: string): SittingSummary[] {
  const rows = db.prepare('SELECT id, block, status, finished_at FROM exam_sittings WHERE format_id = ? ORDER BY id').all(format) as {
    id: number;
    block: BlockId;
    status: SittingStatus;
    finished_at: string | null;
  }[];
  return rows.map((r) => ({ id: r.id, block: r.block, status: r.status, finishedAt: r.finished_at }));
}

// The NaDoch exam of a level also opens once that level is cleared in another track.
function nadochOpenedByOtherTrack(db: Database.Database, track: Track, level: CefrLevel): boolean {
  if (track !== 'generic') return false;
  return db.prepare("SELECT 1 FROM level_clearances WHERE level = ? AND track <> 'generic'").get(level) !== undefined;
}

export function loadExamNode(db: Database.Database, track: Track, level: CefrLevel, now: Date, gating?: LevelGating): ExamNodeState {
  return examNodeState({
    milestonesComplete: milestonesComplete(gating ?? loadLevelGating(db, track, level)),
    nadochOpenedByOtherTrack: nadochOpenedByOtherTrack(db, track, level),
    sittings: sittingSummaries(db, formatId(track, level)),
    now,
  });
}
