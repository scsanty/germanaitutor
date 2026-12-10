'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { authClient } from '@/lib/auth/authClient';
import { safeNext } from '@/lib/auth/nextPath';
import type { AuthProviders } from '@/lib/auth/providers';
import { AuthCard } from './AuthCard';
import { OtherSignIn } from './OtherSignIn';
import { ResendVerification } from './ResendVerification';

const PASSKEY_ONLY: AuthProviders = { google: false, magicLink: false, passkey: true };

// Email and password sign-in, then a passkey, an emailed link and Google (plan 8 Task 2). `failed` is set when a
// link or Google sign-in came back to /login with an error.
export function LoginForm({
  next, providers = PASSKEY_ONLY, failed, signupOpen = false,
}: { next?: string; providers?: AuthProviders; failed?: 'magic-link' | 'google'; signupOpen?: boolean }) {
  const t = useTranslations('auth.login');
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(failed === 'google' ? t('googleFailed') : failed === 'magic-link' ? t('magicLinkInvalid') : null);
  const [notice, setNotice] = useState<string | null>(null);
  // The address of a correct sign-in whose email isn't verified yet.
  const [unverified, setUnverified] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    setUnverified(null);
    try {
      const { error: failure } = await authClient.signIn.email({ email: email.trim(), password });
      if (failure?.code === 'EMAIL_NOT_VERIFIED') {
        setUnverified(email.trim());
        return;
      }
      // S17: shown only after the password was right (Better Auth checks it before the session hook).
      if (failure?.code === 'ACCOUNT_DISABLED') {
        setError(t('disabled'));
        return;
      }
      if (failure) {
        setError(failure.status === 401 || failure.code === 'INVALID_EMAIL_OR_PASSWORD' ? t('invalid') : t('failed'));
        return;
      }
      router.replace(safeNext(next));
      router.refresh();
    } catch {
      setError(t('failed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthCard title={t('title')} intro={t('intro')}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          {t('email')}
          <Input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          {t('password')}
          <Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {notice && (
          <p role="status" className="text-sm">
            {notice}
          </p>
        )}
        {unverified && (
          <div className="flex flex-col gap-2 rounded-md border border-border p-3 text-sm">
            <p className="font-semibold">{t('unverifiedTitle')}</p>
            {providers.magicLink ? (
              <>
                <p>{t('unverified', { email: unverified })}</p>
                <ResendVerification email={unverified} namespace="auth.login" />
              </>
            ) : (
              <p>{t('askOwner')}</p>
            )}
          </div>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? t('submitting') : t('submit')}
        </Button>
      </form>
      <div className="mt-4">
        <OtherSignIn
          providers={providers}
          email={email}
          next={next}
          onMessage={(m) => {
            setError(m?.kind === 'error' ? m.text : null);
            setNotice(m?.kind === 'notice' ? m.text : null);
          }}
        />
      </div>
      {signupOpen && (
        <p className="mt-4 text-center text-sm">
          {t('newHere')}{' '}
          <Link href="/signup" className="underline">
            {t('createAccount')}
          </Link>
        </p>
      )}
    </AuthCard>
  );
}
