import type Database from 'better-sqlite3';
import type { CefrLevel, Profile } from '../types';
import { higherLevel, isAtOrBelow, nextLevel, TRACKS } from '../tutoring/levels';
import { examPassed, isClearedInAnyTrack, recordClearance } from '../levelExam/clearance';
import { createProfileService } from './profileService';
import { createProgressService } from './progressService';

export function createUnlockService(db: Database.Database, { userId }: { userId: string }) {
  const profiles = createProfileService(db, { userId });

  function isLevelUnlocked(level: CefrLevel): boolean {
    return isAtOrBelow(level, profiles.getProfile().highestUnlockedLevel);
  }

  // Unlocks never go down: a level at or below the current ceiling changes nothing.
  function raiseUnlockedLevel(level: CefrLevel, options: { notify: boolean }): Profile {
    const profile = profiles.getProfile();
    if (isAtOrBelow(level, profile.highestUnlockedLevel)) return profile;
    const notice = options.notify
      ? profile.unlockNoticeLevel
        ? higherLevel(profile.unlockNoticeLevel, level)
        : level
      : profile.unlockNoticeLevel;
    return profiles.writeLevelState({ highestUnlockedLevel: level, unlockNoticeLevel: notice });
  }

  function resolveUnlockNotice(action: 'switch' | 'dismiss'): Profile {
    const profile = profiles.getProfile();
    if (!profile.unlockNoticeLevel) return profile;
    return profiles.writeLevelState({
      unlockNoticeLevel: null,
      ...(action === 'switch' ? { activeLevel: profile.unlockNoticeLevel } : {}),
    });
  }

  // Spec: Level Clearing and Unlocking (B1). Runs after lesson completions, test-out passes, exam
  // passes and every tree read. A track clears the level when its lessons are finished (in its own
  // track, or through a concept link, which always joins the same level) AND its exam is passed; the
  // clearance is recorded once. If any track has cleared the level, now or earlier, the next level
  // unlocks everywhere. Unlocks never go down, so levels unlocked before exams existed stay unlocked.
  function checkLevelFinishedAfterCompletion(level: CefrLevel): Profile {
    const progress = createProgressService(db, { userId });
    for (const track of TRACKS) {
      if (progress.isLevelFinished(track, level) && examPassed(db, userId, track, level)) recordClearance(db, userId, track, level, new Date());
    }
    const next = nextLevel(level);
    if (next && isClearedInAnyTrack(db, userId, level)) return raiseUnlockedLevel(next, { notify: true });
    return profiles.getProfile();
  }

  return { isLevelUnlocked, raiseUnlockedLevel, resolveUnlockNotice, checkLevelFinishedAfterCompletion };
}

export type UnlockService = ReturnType<typeof createUnlockService>;
