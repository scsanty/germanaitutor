'use client';

import { useEffect, useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import Markdown from 'react-markdown';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { SectionCard } from '@/components/SectionCard';
import { LEGAL_KINDS, LEGAL_LOCALES, type LegalKind, type LegalLocale } from '@/lib/legal/kinds';

type Texts = Record<LegalKind, Record<LegalLocale, { markdown: string; custom: boolean }>>;

// Task 10 (preflight N5), Owner only: edits the Privacy and Impressum Markdown per language, with a preview. The
// route (PUT /api/admin/legal) checks the role again.
export function LegalTextsCard() {
  const t = useTranslations('legal');
  const id = useId();
  const [texts, setTexts] = useState<Texts | null>(null);
  const [kind, setKind] = useState<LegalKind>('impressum');
  const [locale, setLocale] = useState<LegalLocale>('en');
  const [draft, setDraft] = useState('');
  const [status, setStatus] = useState<'idle' | 'saved' | 'failed'>('idle');

  useEffect(() => {
    fetch('/api/admin/legal')
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { texts: Texts } | null) => body && setTexts(body.texts))
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (texts) setDraft(texts[kind][locale].markdown);
    setStatus('idle');
  }, [texts, kind, locale]);

  async function save() {
    const res = await fetch('/api/admin/legal', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind, locale, markdown: draft }) });
    if (!res.ok) return setStatus('failed');
    const fresh = await fetch('/api/admin/legal').then((r) => r.json()).catch(() => null);
    if (fresh) setTexts(fresh.texts);
    setStatus('saved');
  }

  if (!texts) return null;
  return (
    <SectionCard title={t('title')}>
      <p className="text-sm text-text-muted">{t('hint')}</p>
      <div className="flex flex-wrap gap-3">
        <label className="flex flex-col gap-1 text-sm">
          {t('page')}
          <NativeSelect value={kind} onChange={(e) => setKind(e.target.value as LegalKind)}>
            {LEGAL_KINDS.map((k) => <option key={k} value={k}>{t(k)}</option>)}
          </NativeSelect>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t('language')}
          <NativeSelect value={locale} onChange={(e) => setLocale(e.target.value as LegalLocale)}>
            {LEGAL_LOCALES.map((l) => <option key={l} value={l}>{l.toUpperCase()}</option>)}
          </NativeSelect>
        </label>
      </div>
      <p className="text-sm">{texts[kind][locale].custom ? t('custom') : t('builtIn')}</p>
      <label htmlFor={id} className="text-sm font-semibold">{t('text')}</label>
      <Textarea id={id} rows={12} value={draft} onChange={(e) => setDraft(e.target.value)} className="font-mono" />
      <p className="text-xs text-text-muted">{t('resetHint')}</p>
      <h3 className="text-sm font-semibold">{t('preview')}</h3>
      <div data-testid="legal-preview" className="flex flex-col gap-2 rounded-md border border-border p-3 text-sm"><Markdown>{draft}</Markdown></div>
      <Button onClick={save} className="min-h-11 self-start">{t('save')}</Button>
      {status === 'saved' && <p role="status" className="text-sm font-semibold text-success">{t('saved')}</p>}
      {status === 'failed' && <Alert variant="destructive" role="alert"><AlertDescription>{t('saveFailed')}</AlertDescription></Alert>}
    </SectionCard>
  );
}
