'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SectionCard } from '@/components/SectionCard';
import { authClient } from '@/lib/auth/authClient';

type Passkey = { id: string; name?: string | null; createdAt: string | Date };

// Profile: the signed-in user's passkeys, with "Add a passkey" (the browser's WebAuthn prompt) and Remove.
// Passkeys are bound to the app's address (APP_URL), so they need adding again after a domain move.
export function PasskeyCard() {
  const t = useTranslations('auth.passkeys');
  const [keys, setKeys] = useState<Passkey[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'add' | 'remove' | null>(null);

  const load = useCallback(async () => {
    try {
      const { data, error: failure } = await authClient.passkey.listUserPasskeys();
      if (failure || !data) throw new Error('load');
      setKeys(data as Passkey[]);
    } catch {
      setError(t('loadFailed'));
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(kind: 'add' | 'remove', run: () => Promise<{ error: object | null }>, failed: (code?: string) => string) {
    setBusy(kind);
    setError(null);
    try {
      const { error: failure } = await run();
      if (failure) setError(failed((failure as { code?: string }).code));
      else await load();
    } catch {
      setError(failed());
    } finally {
      setBusy(null);
    }
  }

  const add = () => act('add', () => authClient.passkey.addPasskey(), (code) => (code === 'SESSION_NOT_FRESH' ? t('signInAgain') : t('addFailed')));
  const remove = (id: string) => act('remove', () => authClient.passkey.deletePasskey({ id }), () => t('removeFailed'));

  return (
    <SectionCard title={t('title')}>
      <p className="text-sm text-text-muted">{t('intro')}</p>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {keys?.length === 0 && <p className="text-sm text-text-muted">{t('none')}</p>}
      {keys && keys.length > 0 && (
        <ul className="flex flex-col gap-2">
          {keys.map((key) => {
            const name = key.name || t('unnamed');
            return (
              <li key={key.id} className="flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{name}</span>
                  <span className="block text-sm text-text-muted">{t('added', { date: new Date(key.createdAt).toISOString().slice(0, 10) })}</span>
                </span>
                <Button type="button" variant="secondary" size="sm" disabled={busy !== null} aria-label={t('removeLabel', { name })} onClick={() => remove(key.id)}>
                  {t('remove')}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <Button type="button" variant="secondary" className="self-start" disabled={busy !== null || keys === null} onClick={add}>
        {busy === 'add' ? t('adding') : t('add')}
      </Button>
    </SectionCard>
  );
}
