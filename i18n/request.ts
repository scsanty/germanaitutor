import { getRequestConfig } from 'next-intl/server';
import { getProfileForRequest } from '@/lib/auth/requestProfile';

// The interface language is a profile setting, not a URL segment; signed out, the browser's language (S6).
export default getRequestConfig(async () => {
  const locale = (await getProfileForRequest()).uiLanguage;
  return {
    locale,
    messages: (await import(`../messages/${locale}.json`)).default,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
});
