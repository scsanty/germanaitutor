import { getLocale, getTranslations } from 'next-intl/server';
import { LegalPage } from '@/components/legal/LegalPage';
import { getDb } from '@/lib/db/client';
import { getLegalText, type LegalLocale } from '@/lib/services/legalService';

export const dynamic = 'force-dynamic';

// Public (proxy). The Owner's text, or the built-in one.
export default async function PrivacyPage() {
  const locale = (await getLocale()) as LegalLocale;
  const t = await getTranslations('legal');
  return <LegalPage markdown={getLegalText(getDb(), 'privacy', locale).markdown} backLabel={t('back')} />;
}
