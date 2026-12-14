// Client-safe constants (legalService imports the database; the Owner's editor must not).
export const LEGAL_KINDS = ['privacy', 'impressum'] as const;
export const LEGAL_LOCALES = ['en', 'de'] as const;
export type LegalKind = (typeof LEGAL_KINDS)[number];
export type LegalLocale = (typeof LEGAL_LOCALES)[number];
