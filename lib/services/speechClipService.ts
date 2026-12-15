import type Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CLIP_MAX_AGE_HOURS, EXAM_CLIP_HOLD_HOURS, extensionFor, isValidScope, sniffExtension, speechTmpDir } from '../speech/clips';
import { getSpeechProvider, isUnreachableError, SpeechServiceError, type SpeechProvider, type TranscribedWord, type WhisperModel } from '../speech/speechProvider';
import { errorBodyFor, type ApiErrorBody, type ErrorCode } from '../tutoring/errorCodes';
import { readFormat } from '../exam/formats';
import { getSetting } from './appSettings';

export type SpeechClipErrorKind = 'bad_request' | 'not_found' | 'unavailable';
const STATUS: Record<SpeechClipErrorKind, number> = { bad_request: 400, not_found: 404, unavailable: 503 };
const CODE: Record<SpeechClipErrorKind, ErrorCode> = { bad_request: 'bad_request', not_found: 'not_found', unavailable: 'speech_unavailable' };

export class SpeechClipError extends Error {
  readonly code: ErrorCode;
  constructor(message: string, readonly kind: SpeechClipErrorKind, code?: ErrorCode) {
    super(message);
    this.name = 'SpeechClipError';
    this.code = code ?? CODE[kind];
  }
}

export function toSpeechClipErrorResponse(err: unknown): { status: number; body: ApiErrorBody } | null {
  if (!(err instanceof SpeechClipError)) return null;
  return { status: STATUS[err.kind], body: errorBodyFor(err) };
}

export interface SpeechClipDeps {
  // Preflight S9 (pulled into Task 5, review M1): whose clips. Every clip row carries user_id; reads, deletes and new
  // recordings act on this user's clips only, so another user's clip or scope reads as missing. Task 7: always a user;
  // the maintenance that spans users (the worker's age sweep, a replaced placement exam) is createSpeechClipMaintenance.
  userId: string;
  provider?: SpeechProvider;
  now?: () => Date;
  // Where the files go; defaults to <data dir>/speech-tmp.
  dir?: string;
}

// Who spoke a clip: the student's recordings, and the AI's lines as the partner or the examiner.
export type SpeechClipRole = 'student' | 'partner' | 'examiner';

export interface SpeechClip {
  id: string;
  scope: string;
  role: SpeechClipRole;
  // Absolute path; null when the partner audio could not be rendered.
  path: string | null;
  transcript: string | null;
  words: TranscribedWord[];
  createdAt: string;
}

interface ClipRow {
  id: string;
  scope: string;
  role: SpeechClipRole;
  file: string | null;
  transcript: string | null;
  words: string | null;
  created_at: string;
}

export function whisperModel(db: Database.Database): WhisperModel {
  return getSetting(db, 'whisper_model') === 'medium' ? 'medium' : 'small';
}

// A failure of the speech service, as the error the routes answer with.
function mapProviderError(err: unknown): SpeechClipError | null {
  if (err instanceof SpeechServiceError) {
    if (err.status === 400 && /longer than 5 minutes/i.test(err.message)) {
      return new SpeechClipError('That recording is too long (max. 5 minutes)', 'bad_request', 'audio_too_long');
    }
    if (err.status >= 500) return new SpeechClipError("The speech service isn't available right now", 'unavailable');
    return new SpeechClipError('The recording could not be read', 'bad_request');
  }
  if (isUnreachableError(err)) return new SpeechClipError("The speech service isn't available right now", 'unavailable');
  return null;
}

function removeClipFile(dir: string, file: string | null): void {
  if (file) rmSync(join(dir, file), { force: true });
}

export function createSpeechClipService(db: Database.Database, deps: SpeechClipDeps) {
  const now = deps.now ?? (() => new Date());
  const dir = () => deps.dir ?? speechTmpDir();
  const provider = () => deps.provider ?? getSpeechProvider(db);
  const owner = (): string => deps.userId;

  function insert(id: string, scope: string, role: SpeechClipRole, file: string | null, transcript: string | null, words: TranscribedWord[] | null): void {
    db.prepare('INSERT INTO speech_clips (id, user_id, scope, role, file, transcript, words, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
      id, owner(), scope, role, file, transcript, words ? JSON.stringify(words) : null, now().toISOString()
    );
  }

  // The file goes first; a failed insert takes it back out.
  function store(scope: string, role: SpeechClipRole, audio: Buffer | null, ext: string, transcript: string, words: TranscribedWord[] | null): string {
    const id = randomUUID();
    const file = audio ? writeFile(id, ext, audio) : null;
    try {
      insert(id, scope, role, file, transcript, words);
    } catch (err) {
      removeFile(file);
      throw err;
    }
    return id;
  }

  function writeFile(id: string, ext: string, audio: Buffer): string {
    mkdirSync(dir(), { recursive: true });
    const file = `${id}${ext}`;
    writeFileSync(join(dir(), file), audio);
    return file;
  }

  function removeFile(file: string | null): void {
    removeClipFile(dir(), file);
  }

  // S3: a Teil recording needs an open attempt of a spoken part, a placement one an open session. S9: the attempt must
  // be the user's own; another user's attempt or placement session reads as not open.
  function assertScopeOpen(scope: string): void {
    if (scope.startsWith('teil:')) {
      const row = db.prepare('SELECT format_id, part_id, finished_at FROM teil_attempts WHERE id = ? AND user_id = ?').get(Number(scope.slice(5)), owner()) as
        | { format_id: string; part_id: string; finished_at: string | null }
        | undefined;
      if (!row || row.finished_at) throw new SpeechClipError('This attempt is not open', 'bad_request');
      const part = readFormat(row.format_id)?.parts.find((p) => p.id === row.part_id);
      if (part?.taskType !== 'spoken') throw new SpeechClipError('This attempt takes no recordings', 'bad_request');
    } else if (scope === 'placement') {
      if (!db.prepare('SELECT 1 FROM placement_session WHERE user_id = ?').get(owner())) throw new SpeechClipError('No placement test is open', 'bad_request');
    }
  }

  return {
    // Transcribes an upload and keeps it (file + row) until its scope ends or 6 h pass.
    // `contentType` is the upload's; the raw container is stored as sent.
    async transcribeForScope(scope: string, audio: Buffer, contentType?: string | null) {
      if (!isValidScope(scope)) throw new SpeechClipError('Invalid scope', 'bad_request');
      owner();
      assertScopeOpen(scope);
      if (audio.length === 0) throw new SpeechClipError('The recording is empty', 'bad_request');
      const ext = extensionFor(contentType) ?? sniffExtension(audio);
      if (!ext) throw new SpeechClipError('Unsupported recording format', 'bad_request');
      let result;
      try {
        result = await provider().transcribe(audio, whisperModel(db));
      } catch (err) {
        const mapped = mapProviderError(err);
        if (mapped) throw mapped;
        throw err;
      }
      const id = store(scope, 'student', audio, ext, result.text, result.words);
      return { clipId: id, text: result.text, words: result.words, duration: result.duration };
    },

    // An AI line (the partner's, or the examiner's in a spoken Teil): the ogg when it was rendered, `null` when
    // the text-to-speech failed (text only). The speaker is kept on the row.
    savePartnerClip(scope: string, audioOgg: Buffer | null, transcript: string, speaker: 'partner' | 'examiner' = 'partner'): string {
      if (!isValidScope(scope)) throw new SpeechClipError('Invalid scope', 'bad_request');
      return store(scope, speaker, audioOgg, '.ogg', transcript, null);
    },

    getClip(id: string): SpeechClip | null {
      const row = db.prepare('SELECT * FROM speech_clips WHERE id = ? AND user_id = ?').get(id, deps.userId) as ClipRow | undefined;
      if (!row) return null;
      let words: TranscribedWord[] = [];
      try {
        words = row.words ? (JSON.parse(row.words) as TranscribedWord[]) : [];
      } catch {
        words = [];
      }
      return {
        id: row.id,
        scope: row.scope,
        role: row.role,
        path: row.file ? join(dir(), row.file) : null,
        transcript: row.transcript,
        words,
        createdAt: row.created_at,
      };
    },

    // Removes one clip (row and file), e.g. a partner reply whose turn lost a race.
    deleteClip(id: string): void {
      const row = db.prepare('SELECT file FROM speech_clips WHERE id = ? AND user_id = ?').get(id, owner()) as { file: string | null } | undefined;
      if (!row) return;
      db.prepare('DELETE FROM speech_clips WHERE id = ? AND user_id = ?').run(id, owner());
      removeFile(row.file);
    },

    // Removes the user's clips of a scope, rows and files; returns how many went. Scope strings repeat across users
    // (placement, freestyle:spoken) and Teil ids are sequential, so another user's clips are never touched.
    deleteScope(scope: string): number {
      const rows = db.prepare('SELECT id, file FROM speech_clips WHERE scope = ? AND user_id = ?').all(scope, owner()) as { id: string; file: string | null }[];
      db.prepare('DELETE FROM speech_clips WHERE scope = ? AND user_id = ?').run(scope, owner());
      for (const row of rows) removeFile(row.file);
      return rows.length;
    },
  };
}

// Task 7: the clip maintenance that spans every user, kept apart from the per-user service so no request path can
// reach it by passing no user: the worker's age sweep, and a replaced placement exam ending every user's test.
export function createSpeechClipMaintenance(db: Database.Database, deps: Omit<SpeechClipDeps, 'userId' | 'provider'> = {}) {
  const now = deps.now ?? (() => new Date());
  const dir = () => deps.dir ?? speechTmpDir();
  const removeFile = (file: string | null) => removeClipFile(dir(), file);

  return {
    // Every user's clips of the scope, rows and files.
    deleteScopeForEveryone(scope: string): number {
      const rows = db.prepare('SELECT id, file FROM speech_clips WHERE scope = ?').all(scope) as { id: string; file: string | null }[];
      db.prepare('DELETE FROM speech_clips WHERE scope = ?').run(scope);
      for (const row of rows) removeFile(row.file);
      return rows.length;
    },

    // Clips older than `hours` go, and so do files in the folder that no row owns (left by a crash).
    cleanupOlderThan(hours = CLIP_MAX_AGE_HOURS): number {
      const cutoff = new Date(now().getTime() - hours * 3600_000);
      // The parts of exam sittings still grading, whose block ended within EXAM_CLIP_HOLD_HOURS, keep their clips.
      const held = `scope IN (
        SELECT 'teil:' || json_extract(p.value, '$.attemptId') FROM exam_sittings s, json_each(s.parts) p
        WHERE s.status = 'grading' AND s.finished_at >= ? AND json_extract(p.value, '$.attemptId') IS NOT NULL)`;
      const holdFrom = new Date(now().getTime() - EXAM_CLIP_HOLD_HOURS * 3600_000).toISOString();
      const old = db.prepare(`SELECT id, file FROM speech_clips WHERE created_at < ? AND NOT ${held}`).all(cutoff.toISOString(), holdFrom) as {
        id: string;
        file: string | null;
      }[];
      db.prepare(`DELETE FROM speech_clips WHERE created_at < ? AND NOT ${held}`).run(cutoff.toISOString(), holdFrom);
      for (const row of old) removeFile(row.file);
      if (existsSync(dir())) {
        const owned = new Set((db.prepare('SELECT file FROM speech_clips WHERE file IS NOT NULL').all() as { file: string }[]).map((r) => r.file));
        for (const name of readdirSync(dir())) {
          if (owned.has(name)) continue;
          try {
            if (statSync(join(dir(), name)).mtimeMs < cutoff.getTime()) rmSync(join(dir(), name), { force: true });
          } catch {
            // gone already
          }
        }
      }
      return old.length;
    },
  };
}
