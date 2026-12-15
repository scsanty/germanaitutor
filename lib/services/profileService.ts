import type Database from 'better-sqlite3';
import type { Profile, Theme, Track, CefrLevel, PlacementStatus } from '../types';
import { isAtOrBelow, isCefrLevel } from '../tutoring/levels';
import type { ErrorCode, ErrorParams } from '../tutoring/errorCodes';

interface Row {
  display_name: string;
  ui_language: 'en' | 'de';
  active_track: Track;
  active_level: CefrLevel;
  theme: Theme;
  sound_enabled: number;
  onboarding_complete: number;
  highest_unlocked_level: CefrLevel;
  placement_status: PlacementStatus;
  unlock_notice_level: CefrLevel | null;
  onboarding_choices_saved: number;
  daily_review_cap: number;
  new_words_per_day: number;
  deck_review_cap: number;
  updated_at: string;
}

function rowToProfile(row: Row): Profile {
  return {
    displayName: row.display_name,
    uiLanguage: row.ui_language,
    activeTrack: row.active_track,
    activeLevel: row.active_level,
    theme: row.theme,
    soundEnabled: row.sound_enabled === 1,
    onboardingComplete: row.onboarding_complete === 1,
    highestUnlockedLevel: row.highest_unlocked_level,
    placementStatus: row.placement_status,
    unlockNoticeLevel: row.unlock_notice_level,
    onboardingChoicesSaved: row.onboarding_choices_saved === 1,
    dailyReviewCap: row.daily_review_cap,
    newWordsPerDay: row.new_words_per_day,
    deckReviewCap: row.deck_review_cap,
    updatedAt: row.updated_at,
  };
}

// A client update the profile can't accept; the profile route answers it with 400.
export class ProfileUpdateError extends Error {
  constructor(
    message: string,
    readonly code: ErrorCode = 'bad_request',
    readonly params?: ErrorParams
  ) {
    super(message);
  }
}
export class LockedLevelError extends ProfileUpdateError {}

export const DAILY_REVIEW_CAP_MIN = 1;
export const DAILY_REVIEW_CAP_MAX = 500;

export function isValidDailyReviewCap(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= DAILY_REVIEW_CAP_MIN &&
    value <= DAILY_REVIEW_CAP_MAX
  );
}

function isWholeNumberIn(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

export interface ProfileUpdate {
  displayName?: string;
  uiLanguage?: 'en' | 'de';
  activeTrack?: Track;
  activeLevel?: CefrLevel;
  theme?: Theme;
  soundEnabled?: boolean;
  onboardingComplete?: boolean;
  onboardingChoicesSaved?: boolean;
  dailyReviewCap?: number;
  newWordsPerDay?: number;
  deckReviewCap?: number;
}

export interface LevelStateUpdate {
  activeLevel?: CefrLevel;
  highestUnlockedLevel?: CefrLevel;
  placementStatus?: PlacementStatus;
  unlockNoticeLevel?: CefrLevel | null;
}

export interface ProfileDeps {
  userId: string;
  // S12: the language a new user's profile starts in (the locale their sign-up page was shown in); default English.
  initialLanguage?: 'en' | 'de';
}

// One profile row per user (PK user_id), created on first use. S12: display_name starts from the account's name,
// which is also the certificate holder name.
export function createProfileService(db: Database.Database, { userId, initialLanguage = 'en' }: ProfileDeps) {
  function ensureRow(): void {
    db.prepare(
      `INSERT OR IGNORE INTO profile (user_id, display_name, ui_language) SELECT id, name, ? FROM "user" WHERE id = ?`
    ).run(initialLanguage, userId);
  }

  function getProfile(): Profile {
    ensureRow();
    const row = db.prepare('SELECT * FROM profile WHERE user_id = ?').get(userId) as Row | undefined;
    if (!row) throw new Error('No such user');
    return rowToProfile(row);
  }

  function updateProfile(input: ProfileUpdate): Profile {
    ensureRow();
    const current = getProfile();
    if (
      input.activeLevel !== undefined &&
      (!isCefrLevel(input.activeLevel) || !isAtOrBelow(input.activeLevel, current.highestUnlockedLevel))
    ) {
      throw new LockedLevelError(`Level ${input.activeLevel} is locked`, 'level_locked', { level: String(input.activeLevel) });
    }
    if (input.dailyReviewCap !== undefined && !isValidDailyReviewCap(input.dailyReviewCap)) {
      throw new ProfileUpdateError('The daily review limit must be a whole number from 1 to 500', 'invalid_daily_cap');
    }
    if (input.newWordsPerDay !== undefined && !isWholeNumberIn(input.newWordsPerDay, 0, 50)) {
      throw new ProfileUpdateError('New words per day must be a whole number from 0 to 50', 'invalid_new_words_per_day');
    }
    if (input.deckReviewCap !== undefined && !isWholeNumberIn(input.deckReviewCap, 1, 500)) {
      throw new ProfileUpdateError('The flashcard review limit must be a whole number from 1 to 500', 'invalid_deck_review_cap');
    }
    if (input.theme !== undefined && !['dark', 'light', 'system'].includes(input.theme)) {
      throw new ProfileUpdateError('Theme must be dark, light or system', 'bad_request');
    }
    // A JSON body can carry "false" as a string, which is truthy; only a real boolean is accepted.
    if (input.soundEnabled !== undefined && typeof input.soundEnabled !== 'boolean') {
      throw new ProfileUpdateError('Sound must be on or off (true or false)', 'bad_request');
    }
    db.prepare(
      `UPDATE profile SET display_name = ?, ui_language = ?, active_track = ?, active_level = ?, theme = ?, sound_enabled = ?,
         onboarding_complete = ?, onboarding_choices_saved = ?, daily_review_cap = ?,
         new_words_per_day = ?, deck_review_cap = ?, updated_at = datetime('now')
       WHERE user_id = ?`
    ).run(
      input.displayName ?? current.displayName,
      input.uiLanguage ?? current.uiLanguage,
      input.activeTrack ?? current.activeTrack,
      input.activeLevel ?? current.activeLevel,
      input.theme ?? current.theme,
      (input.soundEnabled ?? current.soundEnabled) ? 1 : 0,
      (input.onboardingComplete ?? current.onboardingComplete) ? 1 : 0,
      (input.onboardingChoicesSaved ?? current.onboardingChoicesSaved) ? 1 : 0,
      input.dailyReviewCap ?? current.dailyReviewCap,
      input.newWordsPerDay ?? current.newWordsPerDay,
      input.deckReviewCap ?? current.deckReviewCap,
      userId
    );
    return getProfile();
  }

  // Level state changes only through the unlock and placement services, never a client PATCH.
  function writeLevelState(update: LevelStateUpdate): Profile {
    ensureRow();
    const current = getProfile();
    db.prepare(
      `UPDATE profile SET active_level = ?, highest_unlocked_level = ?, placement_status = ?, unlock_notice_level = ?,
         updated_at = datetime('now') WHERE user_id = ?`
    ).run(
      update.activeLevel ?? current.activeLevel,
      update.highestUnlockedLevel ?? current.highestUnlockedLevel,
      update.placementStatus ?? current.placementStatus,
      'unlockNoticeLevel' in update ? (update.unlockNoticeLevel ?? null) : current.unlockNoticeLevel,
      userId
    );
    return getProfile();
  }

  return { getProfile, updateProfile, writeLevelState };
}

export type ProfileService = ReturnType<typeof createProfileService>;
