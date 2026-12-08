// The NaDoch! certificate's texts (spec: Certificate and Open Badge; N6: German, with English small print below).
// Pure, so the wording is tested without parsing a PDF (B7).
import type { CefrLevel } from '../types';

export interface Certificate {
  id: string; // UUID, the verification id
  level: CefrLevel;
  holderName: string;
  issuedAt: string;
  writtenPercent: number;
  oralPercent: number;
  credentialJwt: string;
}

// Review Focus 4: the holder when the profile has no display name.
export const FALLBACK_HOLDER = 'NaDoch! learner';
// The spec's notice, verbatim.
export const MOCK_NOTICE = 'NaDoch! mock exam — not an official telc or Goethe certificate';
export const MOCK_NOTICE_DE = 'NaDoch!-Übungsprüfung — kein offizielles telc- oder Goethe-Zertifikat';

export interface Bilingual {
  de: string;
  en: string;
}

export interface CertificateText {
  title: Bilingual;
  holder: string;
  level: Bilingual;
  date: Bilingual;
  scores: Bilingual;
  notice: Bilingual;
  verifyLine: Bilingual;
  verifyUrl: string;
}

export function holderNameOf(displayName: string | null | undefined): string {
  const name = (displayName ?? '').trim();
  return name === '' ? FALLBACK_HOLDER : name;
}

export function certificateTitle(level: CefrLevel): string {
  return `NaDoch! Sprachnachweis ${level}`;
}

export const dateIn = (locale: string, iso: string) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso));
const pct = (n: number) => String(Math.round(n));

export function certificateText(cert: Certificate, verifyUrl: string): CertificateText {
  return {
    title: { de: certificateTitle(cert.level), en: `NaDoch! language certificate, level ${cert.level}` },
    holder: cert.holderName,
    level: {
      de: `hat die NaDoch!-Prüfung auf Niveau ${cert.level} des Gemeinsamen europäischen Referenzrahmens bestanden.`,
      en: `has passed the NaDoch! exam at level ${cert.level} of the Common European Framework of Reference.`,
    },
    date: { de: `Ausgestellt am ${dateIn('de-DE', cert.issuedAt)}`, en: `Issued on ${dateIn('en-GB', cert.issuedAt)}` },
    scores: {
      de: `Schriftliche Prüfung: ${pct(cert.writtenPercent)} %  ·  Mündliche Prüfung: ${pct(cert.oralPercent)} %`,
      en: `Written exam: ${pct(cert.writtenPercent)}%  ·  Oral exam: ${pct(cert.oralPercent)}%`,
    },
    notice: { de: MOCK_NOTICE_DE, en: MOCK_NOTICE },
    verifyLine: { de: `Prüfnummer: ${cert.id}`, en: `Verification ID: ${cert.id}` },
    verifyUrl,
  };
}
