'use client';

import { useId, useRef, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { CircleCheck, Clock } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { pickText, type ContentLanguage } from '@/lib/i18n/localizedText';
import type { BlockId, BlockState } from '@/lib/levelExam/rules';
import type { ExamNodeView, SittingView } from '@/lib/services/examSittingService';
import type { CefrLevel, Track } from '@/lib/types';
import { callApi, codeOf } from './api';
import { ADMIN_CODES, useExamErrorText, useWhen } from './useExamText';

// Spec: the exam page. The format, the two blocks with their state (passed, the retake time, or Start), and the
// rules. Starting can take a while when a new exam has to be written (S12), so it says so.
export function ExamOverview({ track, level, node, onStarted }: { track: Track; level: CefrLevel; node: ExamNodeView; onStarted: (sitting: SittingView) => void }) {
  const t = useTranslations('levelExam');
  const tNode = useTranslations('tree.examNode');
  const language = useLocale() as ContentLanguage;
  const errorText = useExamErrorText();
  const [starting, setStarting] = useState<BlockId | null>(null);
  const [error, setError] = useState<{ text: string; admin: boolean } | null>(null);
  const busy = useRef(false);
  const state = node.state;
  const locked = state.status === 'locked';
  const blocks: BlockState[] = 'blocks' in state ? state.blocks : [];

  async function start(block: BlockId) {
    if (busy.current) return;
    busy.current = true;
    setStarting(block);
    setError(null);
    const res = await callApi<SittingView>(`/api/level-exam/${track}/${level}`, { method: 'POST', body: { block } });
    busy.current = false;
    setStarting(null);
    if (res.ok) return onStarted(res.data);
    setError({ text: errorText(res.body, t('startFailed')), admin: ADMIN_CODES.has(codeOf(res.body) ?? '') });
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl font-bold">{t('title', { level })}</h1>
        <p className="text-text-muted">{node.name}</p>
        {/* The tree node's state, in its words (locked, open, waiting to retake, passed). */}
        {state.status !== 'in_progress' && (
          <Badge variant="outline" className="self-start">
            {tNode(`state.${state.status}`)}
          </Badge>
        )}
      </div>
      {locked && <p className="rounded-xl bg-surface px-4 py-3 text-sm">{t('lockedHint')}</p>}
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>
            {error.text}
            {error.admin && <span className="block">{t('adminHint')}</span>}
          </AlertDescription>
        </Alert>
      )}
      {starting && (
        <p role="status" className="text-sm text-text-muted">
          {t('starting')}
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {node.blocks.map((b) => (
          <BlockCard
            key={b.id}
            title={pickText(b.title, language)}
            minutes={b.minutes}
            state={blocks.find((x) => x.block === b.id)}
            canStart={!locked && state.status !== 'in_progress'}
            busy={starting !== null}
            onStart={() => void start(b.id)}
          />
        ))}
      </div>
      <Rules node={node} />
      <Link href="/" className="text-sm font-medium text-primary underline underline-offset-2">
        {t('backToLessons')}
      </Link>
    </main>
  );
}

function BlockCard(props: { title: string; minutes: number; state?: BlockState; canStart: boolean; busy: boolean; onStart: () => void }) {
  const t = useTranslations('levelExam');
  const when = useWhen();
  const id = useId();
  const { state } = props;
  return (
    <section aria-labelledby={id}>
      <Card className="h-full gap-3 py-5">
        <CardHeader className="px-5">
          <h2 id={id} className="text-lg font-semibold">
            {props.title}
          </h2>
          <p className="text-sm text-text-muted">{t('blockMinutes', { minutes: props.minutes })}</p>
        </CardHeader>
        <CardContent className="px-5">
          {state?.passed ? (
            <p className="flex items-center gap-1.5 font-medium text-success">
              <CircleCheck aria-hidden className="size-4" />
              {t('blockPassed')}
            </p>
          ) : state?.retryAt ? (
            <p className="flex items-center gap-1.5 text-sm text-text-muted">
              <Clock aria-hidden className="size-4" />
              {t('blockRetry', { time: when(state.retryAt) })}
            </p>
          ) : props.canStart && state ? (
            <Button className="min-h-11" onClick={props.onStart} disabled={props.busy}>
              {t('start')}
              <span className="sr-only"> {props.title}</span>
            </Button>
          ) : null}
        </CardContent>
      </Card>
    </section>
  );
}

function Rules({ node }: { node: ExamNodeView }) {
  const t = useTranslations('levelExam');
  const language = useLocale() as ContentLanguage;
  const prep = node.blocks.find((b) => b.id === 'oral')?.prepMinutes ?? 0;
  return (
    <section aria-labelledby="exam-rules" className="flex flex-col gap-2">
      <h2 id="exam-rules" className="text-lg font-semibold">
        {t('rulesTitle')}
      </h2>
      <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
        {node.blocks.map((b) => {
          const block = pickText(b.title, language);
          return <li key={`time-${b.id}`}>{t('ruleTime', { block, minutes: b.minutes })}</li>;
        })}
        {node.blocks.map((b) => {
          const block = pickText(b.title, language);
          const percent = Math.round(b.passRatio * 100);
          return <li key={`pass-${b.id}`}>{b.passBy === 'skill' ? t('rulePassSkill', { block, percent }) : t('rulePassBlock', { block, percent })}</li>;
        })}
        <li>{t('ruleNoOvertime')}</li>
        {prep > 0 && <li>{t('rulePrep', { minutes: prep })}</li>}
        <li>{t('ruleSeparate')}</li>
      </ul>
    </section>
  );
}
