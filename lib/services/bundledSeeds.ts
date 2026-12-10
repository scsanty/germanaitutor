import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { loadSeedIfNeeded } from './curriculumSeedLoader';
import { createPlacementService } from './placementService';
import { createTeilSetService } from './teilSetService';
import { createExamContentService } from './examContentService';

// Loads the bundled curriculum and placement exam into `db` when they are
// missing (a fresh DB, or one emptied by reset/backup-restore), and refreshes a
// bundled placement exam that a newer release changed (never an uploaded one).
// An invalid bundled placement exam still throws, same as before this was extracted.
// Bundled Teil sets load per part when the part's bundle version changes; pool sets are never touched.
// Reserved level exams load per exam when the file's version changes; an uploaded replacement is never touched.
export function loadBundledSeeds(db: Database.Database): void {
  loadSeedIfNeeded(db, join(process.cwd(), 'data', 'curriculum-seed'));
  // Shared content, loaded with no user (userId null: no profile is read and no AI key is used).
  createPlacementService(db, { userId: null }).syncBundledExam(join(process.cwd(), 'data', 'placement-exam.json'));
  createTeilSetService(db, { userId: null }).loadBundled();
  createExamContentService(db, { userId: null }).loadBundled();
}

let seeded = false;

// Request-time entry point: seeds once per server process, never at module scope, because
// Next evaluates the root layout during `next build` and that must not touch a real database.
export function ensureBundledSeeds(getDb: () => Database.Database): void {
  if (seeded) return;
  loadBundledSeeds(getDb());
  seeded = true;
}
