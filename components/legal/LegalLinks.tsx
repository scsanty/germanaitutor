import Link from 'next/link';
import { useTranslations } from 'next-intl';

// The footer links to the two public pages, on the sign-in page and in the app shell.
export function LegalLinks({ className }: { className?: string }) {
  const t = useTranslations('legal');
  return (
    <nav aria-label={t('footer')} className={className ?? 'flex justify-center gap-4 text-xs text-text-muted'}>
      <Link href="/privacy" className="inline-flex min-h-11 items-center underline">
        {t('privacy')}
      </Link>
      <Link href="/impressum" className="inline-flex min-h-11 items-center underline">
        {t('impressum')}
      </Link>
    </nav>
  );
}
