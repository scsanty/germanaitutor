'use client';

import { useId } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { CircleCheck, CircleX } from 'lucide-react';
import { SpokenResult } from '@/components/speaking/SpokenResult';
import { Button } from '@/components/ui/button';
import { LetterResult } from '@/components/writing/LetterResult';
import { pickText, type ContentLanguage } from '@/lib/i18n/localizedText';
import type { SittingPartView, SittingView } from '@/lib/services/examSittingService';
import { cn } from '@/lib/utils';
import { FocusPoints, NadochInvitation } from './FocusPoints';

const round2 = (n: number) => Math.round(n * 100) / 100;

// Spec: a block's result. The total and each part's points against the pass mark, pass or fail, the letter and
// spoken feedback, the focus points and retake time on a failure, and after another track's pass the NaDoch!
// invitation. Per-skill results decide only for Goethe B1–C1 (passBy 'skill'); elsewhere they are information.
export function BlockResult({ sitting, onBack }: { sitting: SittingView; onBack: () => void }) {
  const t = useTranslations('levelExam');
  const language = useLocale() as ContentLanguage;
  const partsId = useId();
  const skillsId = useId();
  const result = sitting.result!;
  const block = t(`block.${sitting.block}`);
  const percent = Math.round(result.passRatio * 100);
  const bySkill = result.passBy === 'skill';
  const reviewed = sitting.parts.filter((p) => p.review?.rubric);

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-2xl font-bold">{t('resultTitle', { block })}</h1>
        <p className={cn('flex items-center gap-1.5 text-lg font-semibold', result.passed ? 'text-success' : 'text-danger')}>
          {result.passed ? <CircleCheck aria-hidden className="size-5" /> : <CircleX aria-hidden className="size-5" />}
          {result.passed ? t('passed') : t('failed')}
        </p>
        <p>{t('total', { score: result.score, max: result.maxScore, percent: result.percent })}</p>
        <p className="text-sm text-text-muted">
          {bySkill ? t('passMarkSkill', { percent }) : t('passMarkBlock', { points: round2(result.passRatio * result.maxScore), percent })}
        </p>
      </div>

      <section aria-labelledby={partsId} className="flex flex-col gap-2">
        <h2 id={partsId} className="text-lg font-semibold">
          {t('partsTitle')}
        </h2>
        <ul className="flex flex-col divide-y divide-border rounded-xl border border-border">
          {sitting.parts.map((p) => (
            <li key={p.partId} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
              <span>{pickText(p.title, language)}</span>
              <span className="font-mono tabular-nums">{t('partScore', { score: p.score ?? 0, max: p.points })}</span>
            </li>
          ))}
        </ul>
      </section>

      {result.modules.length > 1 && (
        <section aria-labelledby={skillsId} className="flex flex-col gap-2">
          <h2 id={skillsId} className="text-lg font-semibold">
            {t('skillsTitle')}
          </h2>
          <ul className="flex flex-col gap-1 text-sm">
            {result.modules.map((m) => {
              const line = t('skillScore', { skill: t(`skill.${m.skill}`), percent: m.percent });
              return (
                <li key={m.skill} className={cn(bySkill && (m.passed ? 'text-success' : 'text-danger'))}>
                  {bySkill ? `${line} · ${m.passed ? t('skillPassed') : t('skillFailed')}` : line}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {reviewed.length > 0 && <Feedback parts={reviewed} />}
      {!result.passed && <FocusPoints result={result} />}
      {result.passed && sitting.track !== 'generic' && sitting.nadochOpen && <NadochInvitation level={sitting.level} />}

      <Button variant="outline" className="min-h-11 self-start" onClick={onBack}>
        {t('backToExam')}
      </Button>
    </main>
  );
}

// The letter and spoken parts' stored grades, with the writing and speaking modules' own result views.
function Feedback({ parts }: { parts: SittingPartView[] }) {
  const t = useTranslations('levelExam');
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-6">
      <h2 id={id} className="text-lg font-semibold">
        {t('feedbackTitle')}
      </h2>
      {parts.map((p) => {
        const { result, rubric, partnerName } = p.review!;
        return (
          <div key={p.partId} className="flex flex-col gap-3">
            <h3 lang="de" className="font-semibold">
              {p.title.de}
            </h3>
            {result.letter ? (
              <LetterResult grade={result.letter} text={result.text ?? ''} rubric={rubric!} tips={result.tips} />
            ) : result.spoken ? (
              <SpokenResult result={result} rubric={rubric!} attemptId={result.attemptId} partnerName={partnerName} />
            ) : null}
          </div>
        );
      })}
    </section>
  );
}
