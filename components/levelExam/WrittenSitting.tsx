'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { FocusLayout } from '@/components/focus/FocusLayout';
import { RunnerHeader } from '@/components/exam/RunnerHeader';
import { useCountdown } from '@/components/exam/useCountdown';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { answeredCount } from '@/components/exam/TaskInputs';
import type { SittingView } from '@/lib/services/examSittingService';
import { callApi, codeOf, minutesToDeadline, offsetOf, sittingUrl } from './api';
import { useExamErrorText } from './useExamText';
import { useWrittenParts } from './useWrittenParts';
import { WrittenPart } from './WrittenPart';

// The last minutes, in which the block clock turns red.
const DANGER_SECONDS = 5 * 60;

// Spec: the written block. One countdown to the server's deadline (the server hands the block in there; this
// clock only shows it), the parts as steps with Previous and Next, drafts saved every 10 s, and "Hand in" after
// a confirmation. At zero the page says the answers were handed in and waits for the results (`onTimeUp`).
export function WrittenSitting({
  sitting,
  onTimeUp,
  onHandedIn,
  onExit,
}: {
  sitting: SittingView;
  onTimeUp: () => void;
  onHandedIn: (sitting: SittingView) => void;
  onExit: () => void;
}) {
  const t = useTranslations('levelExam');
  const errorText = useExamErrorText();
  const [offsetMs] = useState(() => offsetOf(sitting));
  const { secondsLeft, overtime } = useCountdown(sitting.startedAt, minutesToDeadline(sitting), offsetMs);
  const [step, setStep] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [handingIn, setHandingIn] = useState(false);
  const [handInError, setHandInError] = useState<{ text: string; retry: boolean } | null>(null);
  const ended = useRef(false);
  const timeUp = () => {
    if (ended.current) return;
    ended.current = true;
    onTimeUp();
  };
  const parts = useWrittenParts(sitting, timeUp);
  const current = sitting.parts[step];
  const run = parts.runs[current.partId];

  // I3: at zero the changed answers are saved at once (the server takes drafts for 15 s past its deadline),
  // then the page waits for the results. A refused save ends the sitting the same way.
  const flushing = useRef(false);
  useEffect(() => {
    if (!overtime || flushing.current || ended.current) return;
    flushing.current = true;
    void parts.save().finally(timeUp);
  });

  useEffect(() => {
    if (!current.submitted && !parts.runs[current.partId]) void parts.open(current.partId);
    // Opening depends only on the step; `open` ignores a part already being opened.
  }, [current.partId, current.submitted, parts.runs, parts.open]);

  async function handIn() {
    if (handingIn || ended.current) return;
    setHandingIn(true);
    setHandInError(null);
    // I1: the server grades only stored drafts, so the block is handed in only once every answer is saved.
    const saved = await parts.save();
    if (ended.current) return;
    if (!saved) {
      setHandingIn(false);
      return setHandInError({ text: t('handInSaveFailed'), retry: true });
    }
    const res = await callApi<SittingView>(sittingUrl(sitting.id, '/finish'), { method: 'POST' });
    setHandingIn(false);
    if (res.ok) {
      ended.current = true;
      return onHandedIn(res.data);
    }
    if (codeOf(res.body) === 'exam_deadline_passed') return timeUp();
    setHandInError({ text: errorText(res.body, t('handInFailed')), retry: true });
  }

  async function exit() {
    await parts.save();
    onExit();
  }

  const total = sitting.parts.length;
  // I2: parts with no answers: never opened, or opened and still empty (a part opened before a reload, not yet
  // revisited, may hold a server draft, so it isn't counted).
  const unanswered = sitting.parts.filter((p) => {
    if (p.submitted) return false;
    const value = parts.answers[p.partId];
    return value ? answeredCount(value) === 0 : p.attemptId === null;
  }).length;
  const header = (
    <RunnerHeader title={current.title.de} progress={{ current: step + 1, total }} secondsLeft={secondsLeft} overtime={false} danger={secondsLeft <= DANGER_SECONDS} />
  );

  return (
    <FocusLayout progress={null} confirmExit={false} onExit={() => void exit()} header={header} wide>
      <div className="flex flex-1 flex-col gap-4 lg:min-h-0 lg:overflow-y-auto">
        {sitting.parts.map((p, i) => {
          const opened = parts.runs[p.partId];
          const value = parts.answers[p.partId];
          if (!opened || !value) return null;
          return <WrittenPart key={p.partId} run={opened} value={value} onChange={(v) => parts.change(p.partId, v)} active={i === step} disabled={handingIn} />;
        })}
        {current.submitted && <p className="text-text-muted">{t('partHandedIn')}</p>}
        {!current.submitted && !run && parts.openFailed === current.partId && (
          <Alert variant="destructive" role="alert">
            <AlertDescription className="flex flex-col items-start gap-2">
              {t('openFailed')}
              <Button variant="outline" onClick={() => void parts.open(current.partId)}>
                {t('retry')}
              </Button>
            </AlertDescription>
          </Alert>
        )}
      </div>

      <div className="sticky bottom-0 z-[5] mt-4 flex flex-col gap-3 bg-background pt-3 pb-2">
        {parts.saveFailed && (
          <p role="status" className="text-sm text-danger">
            {t('saveFailed')}
          </p>
        )}
        {handInError && (
          <Alert variant="destructive" role="alert">
            <AlertDescription className="flex flex-col items-start gap-2">
              {handInError.text}
              {handInError.retry && (
                <Button variant="outline" onClick={() => void handIn()} disabled={handingIn}>
                  {t('retry')}
                </Button>
              )}
            </AlertDescription>
          </Alert>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" className="min-h-11" onClick={() => setStep(step - 1)} disabled={step === 0}>
            {t('previous')}
          </Button>
          <Button variant="outline" className="min-h-11" onClick={() => setStep(step + 1)} disabled={step === total - 1}>
            {t('next')}
          </Button>
          <Button size="lg" className="min-h-11 sm:ml-auto" onClick={() => setConfirming(true)} disabled={handingIn}>
            {handingIn ? t('handingIn') : t('handIn')}
          </Button>
        </div>
      </div>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogTitle>{t('handInTitle')}</AlertDialogTitle>
          <AlertDialogDescription>{t('handInBody', { total, unanswered })}</AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('keepWorking')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handIn()}>{t('handIn')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </FocusLayout>
  );
}
