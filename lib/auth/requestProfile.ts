import { headers } from 'next/headers';
import { getDb } from '@/lib/db/client';
import { createProfileService } from '@/lib/services/profileService';
import type { Theme } from '@/lib/types';
import { getCurrentUser } from './session';

export type RequestProfile = { uiLanguage: 'en' | 'de'; theme: Theme; soundEnabled: boolean };

// The browser's language: German if Accept-Language prefers it over English, else English.
export function localeFromAcceptLanguage(header: string | null): 'en' | 'de' {
  const ranked = (header ?? '')
    .split(',')
    .map((part, i) => {
      const [tag, ...params] = part.trim().toLowerCase().split(';');
      const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
      return { lang: tag.split('-')[0], q: q ? Number(q.slice(2)) || 0 : 1, i };
    })
    .filter((r) => (r.lang === 'de' || r.lang === 'en') && r.q > 0)
    .sort((a, b) => b.q - a.q || a.i - b.i);
  return ranked[0]?.lang === 'de' ? 'de' : 'en';
}

// Preflight S6: the root layout and i18n render for signed-out pages too (login, sign-up, setup). They get the user's
// profile when signed in, else defaults: the browser's language and the system theme. S12: a new user's profile is
// created here on first render, in the language their sign-up page was shown in.
export async function getProfileForRequest(): Promise<RequestProfile> {
  const locale = localeFromAcceptLanguage((await headers()).get('accept-language'));
  const user = await getCurrentUser();
  if (!user) return { uiLanguage: locale, theme: 'system', soundEnabled: true };
  const { uiLanguage, theme, soundEnabled } = createProfileService(getDb(), { userId: user.id, initialLanguage: locale }).getProfile();
  return { uiLanguage, theme, soundEnabled };
}
