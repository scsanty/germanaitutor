'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { isEmail, MIN_PASSWORD_LENGTH } from '@/lib/auth/rules';
import { AuthCard } from './AuthCard';

type Problem = 'codeRequired' | 'wrongCode' | 'tooManyAttempts' | 'nameRequired' | 'invalidEmail' | 'passwordTooShort' | 'mismatch' | 'done' | 'failed';

// First-run setup: creates the Owner (POST /api/setup), which also signs them in. It needs the one-time setup code
// from the server log or <data dir>/setup-code (final review I1).
export function SetupForm() {
  const t = useTranslations('auth.setup');
  const router = useRouter();
  const [fields, setFields] = useState({ setupCode: '', name: '', email: '', password: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const set = (key: keyof typeof fields) => (e: { target: { value: string } }) => setFields((f) => ({ ...f, [key]: e.target.value }));

  function check(): Problem | null {
    if (!fields.setupCode.trim()) return 'codeRequired';
    if (!fields.name.trim()) return 'nameRequired';
    if (!isEmail(fields.email.trim())) return 'invalidEmail';
    if (fields.password.length < MIN_PASSWORD_LENGTH) return 'passwordTooShort';
    if (fields.password !== fields.confirm) return 'mismatch';
    return null;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const invalid = check();
    setProblem(invalid);
    if (invalid) return;
    setBusy(true);
    try {
      const res = await fetch('/api/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ setupCode: fields.setupCode.trim(), name: fields.name.trim(), email: fields.email.trim(), password: fields.password }),
      });
      if (res.status === 409) return setProblem('done');
      if (res.status === 403) return setProblem('wrongCode');
      if (res.status === 429) return setProblem('tooManyAttempts');
      if (!res.ok) return setProblem('failed');
      router.replace('/');
      router.refresh();
    } catch {
      setProblem('failed');
    } finally {
      setBusy(false);
    }
  }

  const field = (key: keyof typeof fields, type: string, autoComplete: string, label: string) => (
    <label className="flex flex-col gap-1.5 text-sm font-medium">
      {label}
      <Input type={type} autoComplete={autoComplete} required value={fields[key]} onChange={set(key)} />
    </label>
  );

  return (
    <AuthCard title={t('title')} intro={t('intro')}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {field('setupCode', 'text', 'one-time-code', t('setupCode'))}
        <p className="-mt-2 text-xs text-text-muted">{t('setupCodeHint')}</p>
        {field('name', 'text', 'name', t('name'))}
        {field('email', 'email', 'username', t('email'))}
        {field('password', 'password', 'new-password', t('password'))}
        <p className="-mt-2 text-xs text-text-muted">{t('passwordHint', { min: MIN_PASSWORD_LENGTH })}</p>
        {field('confirm', 'password', 'new-password', t('confirm'))}
        {problem && (
          <Alert variant="destructive">
            <AlertDescription>
              {t(problem, { min: MIN_PASSWORD_LENGTH })}
              {problem === 'done' && (
                <>
                  {' '}
                  <Link href="/login" className="underline">
                    {t('toLogin')}
                  </Link>
                </>
              )}
            </AlertDescription>
          </Alert>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? t('submitting') : t('submit')}
        </Button>
      </form>
    </AuthCard>
  );
}
