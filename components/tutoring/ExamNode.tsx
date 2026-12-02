'use client';

import { useId } from 'react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { CircleCheck, Clock, Lock, NotebookPen, Play } from 'lucide-react';
import type { BlockState, ExamNodeState } from '@/lib/levelExam/rules';
import type { CefrLevel, Track } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { cn } from '@/lib/utils';

const STATE_ICON = { locked: Lock, open: Play, in_progress: NotebookPen, cooldown: Clock, passed: CircleCheck } as const;

// Spec: the Exam node, after the level's last milestone. Locked nodes aren't links; every other state
// links to the exam page, where the blocks are started, resumed or reviewed.
export function ExamNode({ track, level, exam }: { track: Track; level: CefrLevel; exam: ExamNodeState }) {
  const t = useTranslations('tree.examNode');
  const headingId = useId();
  const Icon = STATE_ICON[exam.status];
  const locked = exam.status === 'locked';
  const passed = exam.status === 'passed';
  // B9: a block being graded can't be continued; it says its results are being prepared (as the exam page does).
  const grading = exam.status === 'in_progress' && exam.phase === 'grading';
  const action = exam.status === 'open' ? 'start' : exam.status === 'in_progress' && !grading ? 'resume' : 'view';
  // Dark text on the orange gradient in both themes, as for the test-out button.
  const cta = 'min-h-11 bg-highlight-gradient px-5 font-semibold text-text shadow-sm hover:opacity-90 dark:text-background';
  return (
    <section aria-labelledby={headingId}>
      <Card className={cn('gap-4 py-5', locked && 'bg-surface')}>
        <CardHeader className="gap-3 px-4 md:px-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-2">
              <h3 id={headingId} className="text-xl leading-tight">
                {t('title', { level })}
              </h3>
              <Badge
                variant={exam.status === 'open' ? 'default' : 'outline'}
                className={cn('whitespace-normal', passed && 'border-success text-success', locked && 'text-text-muted')}
              >
                <Icon aria-hidden />
                <span>{grading ? t('state.grading') : t(`state.${exam.status}`)}</span>
              </Badge>
            </div>
            {!locked && (
              <Button asChild variant={action === 'view' ? 'outline' : 'default'} className={action === 'view' ? 'min-h-11' : cta}>
                <Link href={`/exam/${track}/${level}`}>{t(action)}</Link>
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="px-4 md:px-6">
          {locked ? (
            <p className="text-sm text-text-muted">{t('lockedHint')}</p>
          ) : (
            'blocks' in exam && <BlockList blocks={exam.blocks} />
          )}
        </CardContent>
      </Card>
    </section>
  );
}

function BlockList({ blocks }: { blocks: BlockState[] }) {
  const t = useTranslations('tree.examNode');
  const format = useFormatter();
  return (
    <ul className="flex flex-col gap-1 text-sm">
      {blocks.map((b) => {
        const block = t(`block.${b.block}`);
        const text = b.passed
          ? t('blockPassed', { block })
          : b.retryAt
            ? t('blockRetry', { block, time: format.dateTime(new Date(b.retryAt), { dateStyle: 'medium', timeStyle: 'short' }) })
            : t('blockNotPassed', { block });
        return (
          <li key={b.block} className={cn('flex items-center gap-1.5', b.passed ? 'text-success' : 'text-text-muted')}>
            {b.passed ? <CircleCheck aria-hidden className="size-4 shrink-0" /> : b.retryAt ? <Clock aria-hidden className="size-4 shrink-0" /> : null}
            <span>{text}</span>
          </li>
        );
      })}
    </ul>
  );
}
