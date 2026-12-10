'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth/authClient';
import { safeNext } from '@/lib/auth/nextPath';
import type { AuthProviders } from '@/lib/auth/providers';

type Message = { kind: 'error' | 'notice'; text: string } | null;

// The sign-in ways besides the password: a passkey, an emailed link (only with SMTP set up) and Google (only with
// its env values). All three are link-only: they sign in to an existing account and never create one (N7).
export function OtherSignIn({
  providers,
  email,
  next,
  onMessage,
}: {
  providers: AuthProviders;
  email: string;
  next?: string;
  onMessage: (message: Message) => void;
}) {
  const t = useTranslations('auth.login');
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const target = safeNext(next);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    onMessage(null);
    try {
      await action();
    } finally {
      setBusy(false);
    }
  }

  const passkey = () =>
    run(async () => {
      try {
        const { error } = await authClient.signIn.passkey();
        if (error) return onMessage({ kind: 'error', text: t('passkeyFailed') });
        router.replace(target);
        router.refresh();
      } catch {
        onMessage({ kind: 'error', text: t('passkeyFailed') });
      }
    });

  const magicLink = () =>
    run(async () => {
      const address = email.trim();
      if (!address) return onMessage({ kind: 'error', text: t('magicLinkNeedsEmail') });
      try {
        const { error } = await authClient.signIn.magicLink({ email: address, callbackURL: target, errorCallbackURL: '/login?failed=magic-link' });
        onMessage(error ? { kind: 'error', text: t('magicLinkFailed') } : { kind: 'notice', text: t('magicLinkSent', { email: address }) });
      } catch {
        onMessage({ kind: 'error', text: t('magicLinkFailed') });
      }
    });

  // On success the client navigates to Google; the callback comes back to `target` or to /login?failed=google.
  const google = () =>
    run(async () => {
      try {
        const { error } = await authClient.signIn.social({ provider: 'google', callbackURL: target, errorCallbackURL: '/login?failed=google' });
        if (error) onMessage({ kind: 'error', text: t('googleFailed') });
      } catch {
        onMessage({ kind: 'error', text: t('googleFailed') });
      }
    });

  return (
    <div className="flex flex-col gap-2">
      <p className="text-center text-sm text-text-muted">{t('or')}</p>
      {providers.passkey && (
        <Button type="button" variant="secondary" disabled={busy} onClick={passkey}>
          {t('passkey')}
        </Button>
      )}
      {providers.magicLink && (
        <Button type="button" variant="secondary" disabled={busy} onClick={magicLink}>
          {t('magicLink')}
        </Button>
      )}
      {providers.google && (
        <Button type="button" variant="secondary" disabled={busy} onClick={google}>
          {t('google')}
        </Button>
      )}
    </div>
  );
}
