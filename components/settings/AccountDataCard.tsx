'use client';

import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Download, Trash2 } from 'lucide-react';
import { useApiErrorText } from '@/components/useApiErrorText';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SectionCard } from '@/components/SectionCard';

// Task 9 (spec: Data rights): every user's own data. "Download my data" is the personal export (GET /api/me/export,
// a zip). "Delete my account" asks for the account's email to be typed; the server checks it again (DELETE /api/me),
// refuses the last Owner, and ends the session, so the browser then goes to the sign-in page.
export function AccountDataCard({ email }: { email: string }) {
  const t = useTranslations('settings.account');
  const errorText = useApiErrorText();
  const fieldId = useId();
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const matches = typed.trim().toLowerCase() === email.toLowerCase();

  function cancel() {
    setConfirming(false);
    setTyped('');
    setError(null);
  }

  async function remove() {
    if (!matches) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/me', { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: typed }) });
      if (!res.ok) {
        setError(errorText(await res.json().catch(() => ({})), t('deleteFailed')));
        setBusy(false);
        return;
      }
    } catch {
      setError(t('deleteFailed'));
      setBusy(false);
      return;
    }
    window.location.href = '/login';
  }

  return (
    <SectionCard title={t('title')}>
      <p className="text-sm text-text-muted">{t('exportHint')}</p>
      <Button asChild variant="secondary" className="min-h-11 self-start border border-border">
        <a href="/api/me/export" download>
          <Download aria-hidden />
          {t('download')}
        </a>
      </Button>
      {confirming ? (
        <div className="flex flex-col gap-3 rounded-lg border border-danger/40 p-3">
          <p className="text-sm">{t('deleteConfirm', { email })}</p>
          <label htmlFor={fieldId} className="text-sm font-semibold">
            {t('typeEmail')}
          </label>
          <Input id={fieldId} type="email" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} className="h-11" />
          <div className="flex flex-wrap gap-2">
            <Button variant="destructive" onClick={remove} disabled={!matches || busy} className="min-h-11">
              {t('deleteYes')}
            </Button>
            <Button variant="secondary" onClick={cancel} className="min-h-11 border border-border">
              {t('cancel')}
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="destructive" onClick={() => setConfirming(true)} className="min-h-11 self-start">
          <Trash2 aria-hidden />
          {t('delete')}
        </Button>
      )}
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </SectionCard>
  );
}
