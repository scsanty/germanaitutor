import type Database from 'better-sqlite3';
import { createExamSittingService, type ExamSittingService } from '../services/examSittingService';

// Preflight B12 / Review Focus 5: the worker's level exam sweep, user-free itself. It finds the due sittings across
// all users WITH their user_id, and closes or grades each one through a service built for that sitting's own user, so
// grading uses that user's AI key and never another user's (or any first-found) key. A sitting without a user (made
// before Accounts and never assigned) is skipped: there is no key it may use.
export interface SweepDeps {
  now?: () => Date;
  serviceFor?: (userId: string) => Pick<ExamSittingService, 'closeDueSitting' | 'gradeSitting'>;
}

type DueRow = { id: number; user_id: string | null };

function forEachOwned(rows: DueRow[]): { id: number; userId: string }[] {
  const owned = rows.filter((r): r is { id: number; user_id: string } => r.user_id !== null);
  if (owned.length < rows.length) console.warn(`Skipped ${rows.length - owned.length} exam sitting(s) without a user`);
  return owned.map((r) => ({ id: r.id, userId: r.user_id }));
}

const serviceOf = (db: Database.Database, deps: SweepDeps) => deps.serviceFor ?? ((userId: string) => createExamSittingService(db, { userId, now: deps.now }));

// Sittings past their deadline (written, oral preparation, the 2 h oral expiry). Returns how many went to grading.
export function closeDueSittings(db: Database.Database, deps: SweepDeps = {}): number {
  const now = (deps.now ?? (() => new Date()))().toISOString();
  const rows = db
    .prepare("SELECT id, user_id FROM exam_sittings WHERE status IN ('preparing','in_progress') AND deadline_at <= ? ORDER BY id")
    .all(now) as DueRow[];
  const service = serviceOf(db, deps);
  return forEachOwned(rows).filter(({ id, userId }) => service(userId).closeDueSitting(id)).length;
}

// Grading sittings whose retry is due (S7).
export async function retryGrading(db: Database.Database, deps: SweepDeps = {}): Promise<void> {
  const now = (deps.now ?? (() => new Date()))().toISOString();
  const rows = db
    .prepare("SELECT id, user_id FROM exam_sittings WHERE status = 'grading' AND (next_grading_at IS NULL OR next_grading_at <= ?) ORDER BY id")
    .all(now) as DueRow[];
  const service = serviceOf(db, deps);
  for (const { id, userId } of forEachOwned(rows)) await service(userId).gradeSitting(id);
}
