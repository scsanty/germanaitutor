'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth/authClient';
import { VERIFY_CALLBACK } from '@/lib/auth/verifyPath';

// "Resend" for the verification email: on the login page after an unverified sign-in, and on /verify-email.
// Better Auth answers the same whether or not the address waits for verification, so nothing leaks.
export function ResendVerification({ email, namespace }: { email: string; namespace: 'auth.login' | 'auth.verify' }) {
  const t = useTranslations(namespace);
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');

  async function resend() {
    setState('sending');
    try {
      const { error } = await authClient.sendVerificationEmail({ email: email.trim(), callbackURL: VERIFY_CALLBACK });
      setState(error ? 'failed' : 'sent');
    } catch {
      setState('failed');
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button type="button" variant="secondary" disabled={state === 'sending' || !email.trim()} onClick={resend}>
        {state === 'sending' ? t('resending') : t('resend')}
      </Button>
      {state === 'sent' && <p role="status" className="text-sm">{t('resent')}</p>}
      {state === 'failed' && <p role="alert" className="text-sm text-destructive">{t('resendFailed')}</p>}
    </div>
  );
}
