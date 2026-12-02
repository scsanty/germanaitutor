import { join } from 'node:path';
import { dataDir } from '../db/client';

// Speech clips live only in `speech_clips` and this folder; backups skip both.
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const CLIP_MAX_AGE_HOURS = 6;
// Level exams (fix round 1): the clips of an oral sitting still in grading are kept past the 6 h sweep for at most
// this long after the block ended, so its grading can retry; after it the sitting is graded with what exists.
export const EXAM_CLIP_HOLD_HOURS = 48;

export function speechTmpDir(): string {
  return join(dataDir(), 'speech-tmp');
}

// lesson:<lessonId>, freestyle:spoken, teil:<attemptId>, placement
export const SCOPE_PATTERN = /^(lesson:[\w-]+|freestyle:spoken|teil:\d+|placement)$/;

export function isValidScope(scope: unknown): scope is string {
  return typeof scope === 'string' && SCOPE_PATTERN.test(scope);
}

// The upload keeps its container: ffmpeg in the speech service reads all three.
const EXTENSIONS: Record<string, string> = { 'audio/webm': '.webm', 'audio/ogg': '.ogg', 'audio/mp4': '.m4a' };
const CONTENT_TYPES: Record<string, string> = { '.webm': 'audio/webm', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4' };

// `audio/webm;codecs=opus` → `.webm`; an unknown or missing type → null.
export function extensionFor(contentType: string | null | undefined): string | null {
  const base = (contentType ?? '').split(';')[0].trim().toLowerCase();
  return EXTENSIONS[base] ?? null;
}

export function contentTypeFor(file: string): string {
  const dot = file.lastIndexOf('.');
  return CONTENT_TYPES[dot >= 0 ? file.slice(dot) : ''] ?? 'application/octet-stream';
}

// The container from the first bytes, for an upload whose type is missing or generic: EBML (webm), Ogg, or MP4's `ftyp`.
export function sniffExtension(audio: Buffer): string | null {
  if (audio.length >= 4 && audio.readUInt32BE(0) === 0x1a45dfa3) return '.webm';
  if (audio.length >= 4 && audio.toString('latin1', 0, 4) === 'OggS') return '.ogg';
  if (audio.length >= 8 && audio.toString('latin1', 4, 8) === 'ftyp') return '.m4a';
  return null;
}
