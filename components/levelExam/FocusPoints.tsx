'use client';

import { useId } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { pickText, type ContentLanguage } from '@/lib/i18n/localizedText';
import type { SittingResult } from '@/lib/services/examSittingService';
import type { CefrLevel } from '@/lib/types';
import { useWhen } from './useExamText';

// Spec: on a failure, the focus points (the parts under 60% and the top mistakes since the sitting started, linked
// like the Dashboard card) and the retake time.
export function FocusPoints({ result }: { result: SittingResult }) {
  const t = useTranslations('levelExam');
  const language = useLocale() as ContentLanguage;
  const when = useWhen();
  const id = useId();
  const focus = result.focus;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h2 id={id} className="text-lg font-semibold">
        {t('focusTitle')}
      </h2>
      {focus && focus.weakParts.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="font-medium">{t('weakParts')}</h3>
          <ul className="flex flex-col gap-1 text-sm">
            {focus.weakParts.map((p) => (
              <li key={p.partId}>{t('weakPart', { part: pickText(p.title, language), percent: p.percent })}</li>
            ))}
          </ul>
          <Link href="/freestyle/exam_practice" className="text-sm font-medium text-primary underline underline-offset-2">
            {t('practisePart')}
          </Link>
        </div>
      )}
      {focus && focus.mistakes.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="font-medium">{t('mistakesTitle')}</h3>
          <ul className="flex flex-col gap-3">
            {focus.mistakes.map((item) => {
              const label = pickText(item.label, language);
              return (
                <li key={item.categoryId} className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <p className="font-medium">{label}</p>
                    <Badge variant="secondary">{t('times', { count: item.count })}</Badge>
                  </div>
                  <p lang="de" className="text-sm">
                    <s className="text-text-muted">{item.example.wrong}</s> → {item.example.right}
                  </p>
                  <Link
                    href={item.lesson ? `/lesson/${item.lesson.id}` : `/freestyle/grammar_drill?topic=${encodeURIComponent(item.drillTopic ?? label)}`}
                    className="text-sm font-medium text-primary underline underline-offset-2"
                  >
                    {item.lesson ? item.lesson.title : t('practiseInFreestyle')}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {result.retryAt && <p className="text-sm">{t('retryAt', { time: when(result.retryAt) })}</p>}
    </section>
  );
}

// Spec: after passing another track's exam, the invitation to the NaDoch! exam at the same level.
export function NadochInvitation({ level }: { level: CefrLevel }) {
  const t = useTranslations('levelExam');
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <Card className="gap-3 py-5">
        <CardHeader className="px-5">
          <h2 id={id} className="text-lg font-semibold">
            {t('inviteTitle')}
          </h2>
        </CardHeader>
        <CardContent className="px-5">
          <Button asChild className="min-h-11">
            <Link href={`/exam/generic/${level}`}>{t('inviteCta', { level })}</Link>
          </Button>
        </CardContent>
      </Card>
    </section>
  );
}
