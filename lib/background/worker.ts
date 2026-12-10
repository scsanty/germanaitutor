import type Database from 'better-sqlite3';
import { createAudioService } from '../services/audioService';
import { closeDueSittings, retryGrading } from '../levelExam/sittingSweeper';
import { createSpeechClipService } from '../services/speechClipService';
import { createNotificationService } from '../services/notificationService';
import { getSpeechProvider, getSpeechUrl } from '../speech/speechProvider';
import { runHealthCheck } from './healthCheck';
import { runContentCheck } from './contentCheck';
import { CLIP_MAX_AGE_HOURS } from '../speech/clips';
import { purgeUnverified } from '../services/accountService';
import { sharedSpeechAvailability } from '../speech/speechAvailability';

const started = Symbol.for('nadoch.worker');

export const JOB_TICK_MS = 5000;
export const HEALTH_TICK_MS = 60_000;
// The content check limits itself to once per 24 h (stored), so an hourly tick survives restarts.
export const CONTENT_TICK_MS = 60 * 60_000;

// One tick: never throws, never overlaps itself. S2: the DB is resolved per tick, so a backup import
// that closes and reopens the database doesn't leave the worker on a closed handle.
export function createTick(name: string, run: () => Promise<void>): () => Promise<void> {
  let busy = false;
  return async () => {
    if (busy) return;
    busy = true;
    try {
      await run();
    } catch (err) {
      console.error(`Background ${name} tick failed:`, err);
    } finally {
      busy = false;
    }
  };
}

// Spec: renders queued audio every 5 s (and closes and grades level exam sittings), checks the speech service every 60 s (speech_down raise and
// resolve) and runs the daily content check. Once per process.
// S19: a sweep at start queues listening content that has no job yet and files that went missing.
export function startBackgroundWorker(getDb: () => Database.Database): void {
  const g = globalThis as unknown as Record<symbol, boolean>;
  if (g[started]) return;
  g[started] = true;
  try {
    const db = getDb();
    createAudioService(db, { notify: createNotificationService(db) }).sweep();
  } catch (err) {
    console.error('Background audio sweep failed:', err);
  }
  const jobs = createTick('audio', () => {
    const db = getDb();
    return createAudioService(db, { notify: createNotificationService(db) }).processPending();
  });
  const health = createTick('health', async () => {
    const db = getDb();
    try {
      createSpeechClipService(db, { userId: null }).cleanupOlderThan(CLIP_MAX_AGE_HOURS); // recordings and transcripts live at most 6 h
    } catch (err) {
      console.error('Speech clip cleanup failed:', err); // never skips the health check below
    }
    try {
      purgeUnverified(db); // sign-ups never verified within the 24 h link window (Task 3 review I2)
    } catch (err) {
      console.error('Unverified account purge failed:', err);
    }
    const url = getSpeechUrl(db);
    const ok = await runHealthCheck(getSpeechProvider(db), createNotificationService(db), url);
    sharedSpeechAvailability().record(url, ok); // S7: requests reuse what the health tick saw
  });
  // Level exams (I8): sittings past their deadline (written, oral preparation, the 2 h oral expiry) are closed even
  // when nobody reads them, and grading sittings whose retry is due are graded again (S7).
  // B12: each sitting is closed and graded by a service for its own user, with that user's AI key.
  const exams = createTick('exams', async () => {
    const db = getDb();
    closeDueSittings(db);
    await retryGrading(db);
  });
  const content = createTick('content', async () => {
    await runContentCheck(getDb());
  });
  setInterval(() => void jobs(), JOB_TICK_MS).unref();
  setInterval(() => void exams(), JOB_TICK_MS).unref();
  setInterval(() => void health(), HEALTH_TICK_MS).unref();
  setInterval(() => void content(), CONTENT_TICK_MS).unref();
}
