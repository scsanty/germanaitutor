// @vitest-environment node
import { afterEach, describe, it, expect, vi } from 'vitest';
import Database from 'better-sqlite3';
import { runMigrations } from '@/lib/db/schema';
import { setSetting } from '@/lib/services/appSettings';
import { DEFAULT_SPEECH_URL, defaultSpeechUrl, getSpeechUrl, saveSpeechUrl } from './speechProvider';

// Preflight S19: in Docker Compose the sidecar is http://speech:5002, set through SPEECH_URL. A URL saved in the
// admin settings still wins; without either, the loopback default.
const db = () => {
  const d = new Database(':memory:');
  runMigrations(d);
  return d;
};
afterEach(() => vi.unstubAllEnvs());

describe('the speech service address', () => {
  it('defaults to loopback without SPEECH_URL', () => {
    vi.stubEnv('SPEECH_URL', '');
    expect(defaultSpeechUrl()).toBe(DEFAULT_SPEECH_URL);
    expect(getSpeechUrl(db())).toBe(DEFAULT_SPEECH_URL);
  });

  it('takes SPEECH_URL (normalised to an origin) before the loopback default', () => {
    vi.stubEnv('SPEECH_URL', 'http://speech:5002/');
    expect(defaultSpeechUrl()).toBe('http://speech:5002');
    expect(getSpeechUrl(db())).toBe('http://speech:5002');
  });

  it('ignores a malformed SPEECH_URL rather than calling it', () => {
    vi.stubEnv('SPEECH_URL', 'http://user:pw@speech:5002/x');
    expect(defaultSpeechUrl()).toBe(DEFAULT_SPEECH_URL);
  });

  it('a saved setting wins, and clearing it goes back to SPEECH_URL', () => {
    vi.stubEnv('SPEECH_URL', 'http://speech:5002');
    const d = db();
    setSetting(d, 'speech_url', 'http://other:5002');
    expect(getSpeechUrl(d)).toBe('http://other:5002');
    expect(saveSpeechUrl(d, '')).toBe('http://speech:5002');
    expect(getSpeechUrl(d)).toBe('http://speech:5002');
  });
});
