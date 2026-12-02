// The public verification page (B4): one self-contained HTML document with inline styles, no script, and every
// interpolated value escaped. German, with English in small print below (N6).
import { LOGO_SVG } from '@/components/brand/logoSvg.generated';
import { MOCK_NOTICE, MOCK_NOTICE_DE, dateIn } from '../certificates/certificateText';
import { isCefrLevel } from '../tutoring/levels';
import type { CefrLevel } from '../types';
import type { VerifiedCredential } from './credential';

export const VERIFY_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:";

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export interface VerifiedFacts {
  holder: string;
  level: CefrLevel;
  issuedAt: string;
}

// The facts the page shows, or null when the verified payload doesn't have the expected shape.
export function factsOf(credential: VerifiedCredential): VerifiedFacts | null {
  const subject = credential.credentialSubject;
  const level = subject?.achievement?.id?.split('/').pop();
  const issuedAt = credential.validFrom;
  if (typeof subject?.name !== 'string' || !isCefrLevel(level) || typeof issuedAt !== 'string' || Number.isNaN(Date.parse(issuedAt))) {
    return null;
  }
  return { holder: subject.name, level, issuedAt };
}

const LOGO = `data:image/svg+xml;base64,${Buffer.from(LOGO_SVG, 'utf8').toString('base64')}`;

const STYLE = `
  :root { color-scheme: light; }
  body { margin: 0; background: #f4f7f6; color: #1f2d2b; font-family: Nunito, "Segoe UI", system-ui, sans-serif; }
  main { max-width: 34rem; margin: 2.5rem auto; padding: 2rem 1.5rem; background: #fff; border: 3px solid #0f766e; border-radius: 1rem; }
  img { display: block; width: 12rem; height: auto; margin: 0 auto 1.5rem; }
  h1 { margin: 0; font-size: 1.75rem; text-align: center; }
  .en { display: block; font-size: .8rem; font-weight: 400; color: #5b6b68; margin-top: .15rem; }
  .status { text-align: center; margin: 0 0 1.5rem; }
  .ok h1 { color: #0f766e; } .bad h1 { color: #b42318; }
  dl { display: grid; grid-template-columns: auto 1fr; gap: .75rem 1rem; margin: 0 0 1.5rem; }
  dt { font-weight: 700; } dd { margin: 0; overflow-wrap: anywhere; }
  .notice { padding: .75rem 1rem; border-radius: .5rem; background: #fff4e5; color: #8a4b08; font-weight: 700; }
  p { line-height: 1.5; }
  @media (max-width: 30rem) { main { margin: 1rem; padding: 1.5rem 1rem; } dl { grid-template-columns: 1fr; gap: .25rem; } dd { margin-bottom: .5rem; } }
`;

const bilingual = (de: string, en: string) => `${escapeHtml(de)}<span class="en">${escapeHtml(en)}</span>`;

function document(title: string, body: string): string {
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(title)}</title>
<style>${STYLE}</style>
</head>
<body>
<main>
<img src="${LOGO}" alt="NaDoch!">
${body}
</main>
</body>
</html>
`;
}

export function validPage(facts: VerifiedFacts): string {
  return document(
    'NaDoch! Nachweis gültig',
    `<div class="status ok"><h1>${bilingual('Gültig', 'Valid')}</h1></div>
<p>${bilingual('Die Signatur dieses Nachweises wurde geprüft.', 'The signature of this credential has been checked.')}</p>
<dl>
<dt>${bilingual('Inhaber/in', 'Holder')}</dt><dd>${escapeHtml(facts.holder)}</dd>
<dt>${bilingual('Niveau', 'Level')}</dt><dd>${escapeHtml(`NaDoch! Sprachnachweis ${facts.level}`)}</dd>
<dt>${bilingual('Ausgestellt am', 'Issued on')}</dt><dd>${bilingual(dateIn('de-DE', facts.issuedAt), dateIn('en-GB', facts.issuedAt))}</dd>
</dl>
<p class="notice">${bilingual(MOCK_NOTICE_DE, MOCK_NOTICE)}</p>`
  );
}

export function invalidPage(): string {
  return document(
    'NaDoch! Nachweis ungültig',
    `<div class="status bad"><h1>${bilingual('Ungültig', 'Not valid')}</h1></div>
<p>${bilingual(
      'Dieser Nachweis ist unbekannt oder seine Signatur stimmt nicht.',
      'This credential is unknown, or its signature does not match.'
    )}</p>`
  );
}
