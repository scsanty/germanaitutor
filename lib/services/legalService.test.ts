import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { getDb, closeDb } from '@/lib/db/client';
import { getLegalText, saveLegalText, LegalInputError, MAX_LEGAL_CHARS } from './legalService';

describe('legalService', () => {
  beforeEach(() => {
    process.env.GAIT_DATA_DIR = mkdtempSync(join(tmpdir(), 'gait-legal-'));
  });
  afterEach(() => {
    closeDb();
    delete process.env.GAIT_DATA_DIR;
  });

  it('falls back to the built-in text, which has no personal data, when nothing is saved', () => {
    const impressum = getLegalText(getDb(), 'impressum', 'en');
    expect(impressum).toMatchObject({ custom: false });
    expect(impressum.markdown).toMatch(/Placeholder/);
    expect(getLegalText(getDb(), 'impressum', 'de').markdown).toMatch(/Platzhalter/);
    expect(getLegalText(getDb(), 'privacy', 'de').markdown).toMatch(/^# Datenschutz/);
  });

  it('saves per page and language, and an empty save returns to the default', () => {
    saveLegalText(getDb(), 'impressum', 'en', '# Mine\n\nExample Street 1');
    expect(getLegalText(getDb(), 'impressum', 'en')).toEqual({ markdown: '# Mine\n\nExample Street 1', custom: true });
    expect(getLegalText(getDb(), 'impressum', 'de').custom).toBe(false);
    expect(getLegalText(getDb(), 'privacy', 'en').custom).toBe(false);
    saveLegalText(getDb(), 'impressum', 'en', '   ');
    expect(getLegalText(getDb(), 'impressum', 'en').custom).toBe(false);
  });

  it('rejects an unknown page, language, or an over-long text', () => {
    expect(() => saveLegalText(getDb(), 'terms' as never, 'en', 'x')).toThrow(LegalInputError);
    expect(() => saveLegalText(getDb(), 'privacy', 'fr' as never, 'x')).toThrow(LegalInputError);
    expect(() => saveLegalText(getDb(), 'privacy', 'en', 'x'.repeat(MAX_LEGAL_CHARS + 1))).toThrow(LegalInputError);
  });
});
