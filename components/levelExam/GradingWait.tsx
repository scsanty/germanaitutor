'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { LoaderCircle } from 'lucide-react';
import type { SittingView } from '@/lib/services/examSittingService';
import { callApi, sittingUrl } from './api';

export const POLL_MS = 5000;

// B9 + spec (Grading failure): while a block is graded the student sees "Your results are being prepared". The
// sitting is read at once and then every few seconds; a read also lets the server hand in a sitting past its
// deadline. `timesUp` adds the auto-submit notice.
export function GradingWait({ sittingId, timesUp, onUpdate }: { sittingId: number; timesUp: boolean; onUpdate: (sitting: SittingView) => void }) {
  const t = useTranslations('levelExam');
  const update = useRef(onUpdate);
  update.current = onUpdate;
  const timesUpRef = useRef(timesUp);
  timesUpRef.current = timesUp;

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function poll() {
      const res = await callApi<SittingView>(sittingUrl(sittingId));
      if (stopped) return;
      // After the client's clock reached zero, a sitting the server hasn't closed yet (a second of clock skew)
      // is read again rather than reopened.
      const done = res.ok && res.data.status !== 'grading' && !(timesUpRef.current && (res.data.status === 'in_progress' || res.data.status === 'preparing'));
      if (res.ok && done) return update.current(res.data);
      timer = setTimeout(() => void poll(), POLL_MS);
    }
    void poll();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [sittingId]);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col items-center gap-4 px-4 py-16 text-center">
      {timesUp && (
        <p role="status" className="w-full rounded-xl border border-danger/50 bg-danger/10 px-4 py-3 font-medium">
          {t('timesUp')}
        </p>
      )}
      <LoaderCircle aria-hidden className="size-8 animate-spin text-primary motion-reduce:animate-none" />
      <h1 className="font-heading text-xl font-bold">{t('preparing')}</h1>
      <p className="text-text-muted">{t('preparingHint')}</p>
      <Link href="/" className="text-sm font-medium text-primary underline underline-offset-2">
        {t('backToLessons')}
      </Link>
    </main>
  );
}
