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

type Problem =
  | 'nameRequired' | 'invalidEmail' | 'passwordTooShort' | 'mismatch' | 'failed' | 'closed'
  | 'inviteInvalid' | 'inviteUsed' | 'inviteExpired' | 'emailMismatch' | 'emailTaken';

const FROM_SERVER: Record<string, Problem> = {
  signup_closed: 'closed', invite_invalid: 'inviteInvalid', invite_used: 'inviteUsed', invite_expired: 'inviteExpired',
  invite_email_mismatch: 'emailMismatch', email_taken: 'emailTaken',
};
const INVITE_PROBLEM = { invalid: 'inviteInvalid', used: 'inviteUsed', expired: 'inviteExpired' } as const;

export type SignupFormProps = {
  invite?: string; // a usable invite token from ?invite=
  inviteStatus?: 'ok' | 'invalid' | 'used' | 'expired';
  lockedEmail?: string; // the invite is bound to this address
  open?: boolean; // open sign-up is on (only matters without an invite)
  // The email is trusted (bound invite, or SMTP off): the password is chosen now. Otherwise the emailed link asks
  // for it, so no password exists before the mailbox is proven (Task 3 re-review N2).
  askPassword?: boolean;
};

const ToLogin = ({ t }: { t: ReturnType<typeof useTranslations> }) => (
  <p className="text-center text-sm">
    {t('haveAccount')}{' '}
    <Link href="/login" className="underline">
      {t('toLogin')}
    </Link>
  </p>
);

// Sign-up (plan 8 Task 3): through an invite link, or open sign-up when the Owner has switched it on. The server
// (POST /api/signup) decides; this only shows its answer.
export function SignupForm({ invite, inviteStatus, lockedEmail, open = false, askPassword = false }: SignupFormProps) {
  const t = useTranslations('auth.signup');
  const router = useRouter();
  const [fields, setFields] = useState({ name: '', email: lockedEmail ?? '', password: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const set = (key: keyof typeof fields) => (e: { target: { value: string } }) => setFields((f) => ({ ...f, [key]: e.target.value }));

  if (inviteStatus && inviteStatus !== 'ok') return <Blocked title={t('title')} message={t(INVITE_PROBLEM[inviteStatus])} footer={<ToLogin t={t} />} />;
  if (!invite && !open) return <Blocked title={t('closedTitle')} message={t('closed')} footer={<ToLogin t={t} />} />;
  if (sentTo)
    return (
      <AuthCard title={t('checkEmailTitle')}>
        <p role="status" className="text-sm">{t('checkEmail', { email: sentTo })}</p>
      </AuthCard>
    );

  function check(): Problem | null {
    if (!fields.name.trim()) return 'nameRequired';
    if (!isEmail(fields.email.trim())) return 'invalidEmail';
    if (!askPassword) return null;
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
      const email = fields.email.trim();
      const res = await fetch('/api/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invite, name: fields.name.trim(), email, ...(askPassword ? { password: fields.password } : {}) }),
      });
      const data = (await res.json().catch(() => ({}))) as { status?: string; error?: string };
      if (!res.ok) return setProblem(FROM_SERVER[data.error ?? ''] ?? 'failed');
      if (data.status === 'verify') return setSentTo(email);
      router.replace('/');
      router.refresh();
    } catch {
      setProblem('failed');
    } finally {
      setBusy(false);
    }
  }

  const field = (key: keyof typeof fields, type: string, autoComplete: string, label: string, readOnly = false) => (
    <label className="flex flex-col gap-1.5 text-sm font-medium">
      {label}
      <Input type={type} autoComplete={autoComplete} required readOnly={readOnly} value={fields[key]} onChange={set(key)} />
    </label>
  );

  return (
    <AuthCard title={t('title')} intro={askPassword ? t('intro') : invite ? t('introPending') : t('introOpenPending')}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {field('name', 'text', 'name', t('name'))}
        {field('email', 'email', 'username', t('email'), Boolean(lockedEmail))}
        {lockedEmail && <p className="-mt-2 text-xs text-text-muted">{t('emailLocked')}</p>}
        {askPassword && (
          <>
            {field('password', 'password', 'new-password', t('password'))}
            <p className="-mt-2 text-xs text-text-muted">{t('passwordHint', { min: MIN_PASSWORD_LENGTH })}</p>
            {field('confirm', 'password', 'new-password', t('confirm'))}
          </>
        )}
        {problem && (
          <Alert variant="destructive">
            <AlertDescription>{t(problem, { min: MIN_PASSWORD_LENGTH })}</AlertDescription>
          </Alert>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? t('submitting') : t('submit')}
        </Button>
        <ToLogin t={t} />
      </form>
    </AuthCard>
  );
}

function Blocked({ title, message, footer }: { title: string; message: string; footer: React.ReactNode }) {
  return (
    <AuthCard title={title}>
      <div className="flex flex-col gap-4">
        <Alert variant="destructive">
          <AlertDescription>{message}</AlertDescription>
        </Alert>
        {footer}
      </div>
    </AuthCard>
  );
}
