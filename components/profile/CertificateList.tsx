'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import type { ExamHistoryCertificate } from '@/app/api/level-exam/history/route';
import { FALLBACK_HOLDER } from '@/lib/certificates/certificateText';
import type { CefrLevel } from '@/lib/types';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useApiErrorText } from '@/components/useApiErrorText';

const linkClass = 'inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline';

// Profile → Exams → Certificates: download, badge, regenerate with the current name (S14, Review Focus 4), and
// issue a certificate whose signing failed when the level was passed.
export function CertificateList({ certificates, issuable, onChanged }: { certificates: ExamHistoryCertificate[]; issuable: CefrLevel[]; onChanged: () => void }) {
  const t = useTranslations('profile');
  const errorText = useApiErrorText();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function run(key: string, level: CefrLevel, request: () => Promise<Response>) {
    setBusy(key);
    setError(null);
    setDone(null);
    try {
      const res = await request();
      const data = await res.json().catch(() => null);
      if (!res.ok) throw data;
      setDone(t('certificateUpdated', { level }));
      onChanged();
    } catch (err) {
      setError(errorText(err, t('certificateActionFailed')));
    } finally {
      setBusy(null);
    }
  }

  const regenerate = (c: ExamHistoryCertificate) => run(c.id, c.level, () => fetch(`/api/certificates/${c.id}/regenerate`, { method: 'POST' }));
  const issue = (level: CefrLevel) =>
    run(level, level, () => fetch('/api/certificates', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ level }) }));

  if (certificates.length === 0 && issuable.length === 0) return null;
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-base font-semibold">{t('certificates')}</h3>
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <p role="status" className="text-sm text-text-muted empty:hidden">
        {done}
      </p>
      <ul className="divide-y divide-border">
        {certificates.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
            <div className="min-w-0">
              <p className="text-sm font-medium">{t('certificateRow', { level: c.level, date: c.issuedAt.slice(0, 10) })}</p>
              <p className="text-sm text-text-muted">{t('certificateHolder', { name: c.holderName })}</p>
              {c.holderName === FALLBACK_HOLDER && (
                <p className="text-sm">
                  {t.rich('certificateNameMissing', {
                    link: (chunks) => (
                      <a href="#profile-name" className="font-medium text-primary underline underline-offset-4">
                        {chunks}
                      </a>
                    ),
                  })}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-4">
              {/* Plain anchors: the PDF and the baked badge PNG are downloads, and the badge page is public, outside the app shell. */}
              <a href={`/api/certificates/${c.id}/pdf`} className={linkClass} aria-label={t('certificateDownloadLabel', { level: c.level })}>
                {t('certificateDownload')}
              </a>
              <a href={`/badges/verify/${c.id}`} className={linkClass} aria-label={t('certificateBadgeLabel', { level: c.level })}>
                {t('certificateBadge')}
              </a>
              <a href={`/badges/credentials/${c.id}.png`} className={linkClass} aria-label={t('certificateBadgePngLabel', { level: c.level })} download>
                {t('certificateBadgePng')}
              </a>
              <Button variant="outline" className="min-h-11" disabled={busy !== null} onClick={() => regenerate(c)} aria-label={t('certificateRegenerateLabel', { level: c.level })}>
                {t('certificateRegenerate')}
              </Button>
            </div>
          </li>
        ))}
        {issuable.map((level) => (
          <li key={level} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
            <p className="text-sm">{t('certificateMissing', { level })}</p>
            <Button className="min-h-11" disabled={busy !== null} onClick={() => issue(level)} aria-label={t('certificateIssueLabel', { level })}>
              {t('certificateIssue')}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
