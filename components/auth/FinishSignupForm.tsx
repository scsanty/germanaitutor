'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { MIN_PASSWORD_LENGTH } from '@/lib/auth/rules';
import { AuthCard } from './AuthCard';

type Problem = 'passwordTooShort' | 'mismatch' | 'invalid' | 'failed';

// The emailed finish link (Task 3 re-review N2): choosing the password here is what confirms the email. The token
// is used only on submit (POST /api/signup/finish), so opening or prefetching the page spends nothing.
export function FinishSignupForm({ token }: { token: string }) {
  const t = useTranslations('auth.finish');
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(token ? null : 'invalid');
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const invalid: Problem | null = password.length < MIN_PASSWORD_LENGTH ? 'passwordTooShort' : password !== confirm ? 'mismatch' : null;
    setProblem(invalid);
    if (invalid) return;
    setBusy(true);
    try {
      const res = await fetch('/api/signup/finish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = (await res.json().catch(() => ({}))) as { status?: string; error?: string };
      if (res.status === 410) return setProblem('invalid');
      if (!res.ok) return setProblem(data.error === 'invalid_input' ? 'passwordTooShort' : 'failed');
      if (data.status !== 'signedIn') return setDone(true);
      router.replace('/');
      router.refresh();
    } catch {
      setProblem('failed');
    } finally {
      setBusy(false);
    }
  }

  if (done)
    return (
      <AuthCard title={t('title')}>
        <p role="status" className="text-sm">
          {t('done')}{' '}
          <Link href="/login" className="underline">{t('toLogin')}</Link>
        </p>
      </AuthCard>
    );

  return (
    <AuthCard title={t('title')} intro={t('intro')}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          {t('password')}
          <Input type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <p className="-mt-2 text-xs text-text-muted">{t('passwordHint', { min: MIN_PASSWORD_LENGTH })}</p>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          {t('confirm')}
          <Input type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </label>
        {problem && (
          <Alert variant="destructive">
            <AlertDescription>{t(problem, { min: MIN_PASSWORD_LENGTH })}</AlertDescription>
          </Alert>
        )}
        <Button type="submit" disabled={busy || !token}>
          {busy ? t('submitting') : t('submit')}
        </Button>
      </form>
    </AuthCard>
  );
}
