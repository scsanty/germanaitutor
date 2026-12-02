'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ExamHistoryCertificate, ExamHistorySitting } from '@/app/api/level-exam/history/route';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { SectionCard } from '@/components/SectionCard';

type History = { sittings: ExamHistorySitting[]; certificates: ExamHistoryCertificate[] };

const linkClass = 'inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline';

// Profile → Exams: every sitting with a link to its result, and the NaDoch certificates.
export function ExamHistoryCard() {
  const t = useTranslations('profile');
  const tExam = useTranslations('levelExam');
  const tTracks = useTranslations('tracks');
  const [history, setHistory] = useState<History | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch('/api/level-exam/history')
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const data = await res.json();
        if (!Array.isArray(data?.sittings) || !Array.isArray(data?.certificates)) throw new Error('bad shape');
        setHistory(data);
      })
      .catch(() => setFailed(true));
  }, []);

  const statusText = (s: ExamHistorySitting) =>
    s.status === 'passed' ? t('examPassed') : s.status === 'failed' ? t('examFailed') : s.status === 'grading' ? t('examGrading') : t('examOpen');

  return (
    <SectionCard title={t('exams')} className="md:col-span-2">
      {failed && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{t('examsLoadFailed')}</AlertDescription>
        </Alert>
      )}
      {!history && !failed && <Skeleton className="h-16 w-full" />}
      {history && history.sittings.length === 0 && <p className="text-text-muted">{t('examsNone')}</p>}
      {history && history.sittings.length > 0 && (
        <ul className="divide-y divide-border">
          {history.sittings.map((s) => {
            const parts = { track: tTracks(s.track), level: s.level, block: tExam(`block.${s.block}`), date: s.date };
            return (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{t('examRow', parts)}</p>
                  <p className="text-sm text-text-muted">
                    {s.score !== null && s.maxScore !== null && <span className="after:content-['_·_']">{t('examScore', { score: s.score, max: s.maxScore })}</span>}
                    <span>{statusText(s)}</span>
                  </p>
                </div>
                <Link href={`/exam/${s.track}/${s.level}?sitting=${s.id}`} className={linkClass} aria-label={t('examResultLabel', parts)}>
                  {t('examResult')}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {history && history.certificates.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="text-base font-semibold">{t('certificates')}</h3>
          <ul className="divide-y divide-border">
            {history.certificates.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-4 py-2">
                <p className="text-sm font-medium">{t('certificateRow', { level: c.level, date: c.issuedAt.slice(0, 10) })}</p>
                <div className="flex gap-4">
                  {/* Plain anchors: the PDF is a download and the badge page is public, outside the app shell. */}
                  <a href={`/api/certificates/${c.id}/pdf`} className={linkClass} aria-label={t('certificateDownloadLabel', { level: c.level })}>
                    {t('certificateDownload')}
                  </a>
                  <a href={`/badges/verify/${c.id}`} className={linkClass} aria-label={t('certificateBadgeLabel', { level: c.level })}>
                    {t('certificateBadge')}
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </SectionCard>
  );
}
