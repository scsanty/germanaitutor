import type Database from 'better-sqlite3';
import { deleteSetting, getSetting, setSetting } from './appSettings';
import { LEGAL_KINDS, LEGAL_LOCALES, type LegalKind, type LegalLocale } from '../legal/kinds';
import { IMPRESSUM_DE, PRIVACY_DE } from '../legal/defaultsDe';
import { IMPRESSUM_EN, PRIVACY_EN } from '../legal/defaultsEn';

// The Privacy and Impressum pages (Task 10, preflight N5). The Owner's Markdown lives in app_settings, one entry per
// page and language, never in the repo. With nothing saved, the built-in text is shown: the privacy text describes
// the app; the Impressum is a placeholder.
export { LEGAL_KINDS, LEGAL_LOCALES, type LegalKind, type LegalLocale };
export const MAX_LEGAL_CHARS = 20_000;

export class LegalInputError extends Error {}

const DEFAULTS: Record<LegalKind, Record<LegalLocale, string>> = {
  privacy: { en: PRIVACY_EN, de: PRIVACY_DE },
  impressum: { en: IMPRESSUM_EN, de: IMPRESSUM_DE },
};

const keyOf = (kind: LegalKind, locale: LegalLocale) => `legal.${kind}.${locale}`;

function check(kind: unknown, locale: unknown): asserts kind is LegalKind {
  if (!(LEGAL_KINDS as readonly unknown[]).includes(kind)) throw new LegalInputError('Unknown page');
  if (!(LEGAL_LOCALES as readonly unknown[]).includes(locale)) throw new LegalInputError('Unknown language');
}

export function getLegalText(db: Database.Database, kind: LegalKind, locale: LegalLocale): { markdown: string; custom: boolean } {
  check(kind, locale);
  const saved = getSetting(db, keyOf(kind, locale));
  return saved ? { markdown: saved, custom: true } : { markdown: DEFAULTS[kind][locale], custom: false };
}

// An empty text removes the Owner's version, so the built-in one shows again.
export function saveLegalText(db: Database.Database, kind: LegalKind, locale: LegalLocale, markdown: string): void {
  check(kind, locale);
  if (typeof markdown !== 'string') throw new LegalInputError('Send the text as a string');
  if (markdown.length > MAX_LEGAL_CHARS) throw new LegalInputError(`The text is longer than ${MAX_LEGAL_CHARS} characters`);
  if (markdown.trim() === '') deleteSetting(db, keyOf(kind, locale));
  else setSetting(db, keyOf(kind, locale), markdown);
}
