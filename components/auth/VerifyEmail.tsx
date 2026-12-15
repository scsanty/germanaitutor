'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AuthCard } from './AuthCard';
import { ResendVerification } from './ResendVerification';

export type VerifyState = 'pending' | 'invalid' | 'done';

// /verify-email: the verification link lands here (done, or invalid when expired or forged); "pending" is the
// page reached without a link. Resend needs the Owner's SMTP settings.
export function VerifyEmail({ state, emailEnabled }: { state: VerifyState; emailEnabled: boolean }) {
  const t = useTranslations('auth.verify');
  const [email, setEmail] = useState('');

  if (state === 'done')
    return (
      <AuthCard title={t('doneTitle')} intro={t('done')}>
        <Button asChild className="w-full">
          <Link href="/">{t('continue')}</Link>
        </Button>
      </AuthCard>
    );

  return (
    <AuthCard title={t('title')} intro={state === 'invalid' ? t('invalid') : t('intro')}>
      {emailEnabled ? (
        <div className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            {t('email')}
            <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <ResendVerification email={email} namespace="auth.verify" />
        </div>
      ) : (
        <p className="text-sm">{t('askOwner')}</p>
      )}
    </AuthCard>
  );
}
