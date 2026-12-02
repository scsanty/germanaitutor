'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Alert, AlertDescription } from '@/components/ui/alert';
import type { ExamNodeView, SittingView } from '@/lib/services/examSittingService';
import type { CefrLevel, Track } from '@/lib/types';
import { callApi, isGraded, sittingUrl } from './api';
import { BlockResult } from './BlockResult';
import { ExamOverview } from './ExamOverview';
import { GradingWait } from './GradingWait';
import { OralSitting } from './OralSitting';
import { WrittenSitting } from './WrittenSitting';

type Screen =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'overview'; node: ExamNodeView }
  | { kind: 'sitting'; sitting: SittingView }
  | { kind: 'waiting'; sittingId: number; timesUp: boolean };

// The exam page's screens: the overview, a running sitting (resumed after a reload from the node's
// sittingId), the wait while a block is graded, and the block's result. `sittingId` opens one sitting
// directly (a result linked from elsewhere).
export function LevelExamPage({ track, level, sittingId }: { track: Track; level: CefrLevel; sittingId?: number }) {
  const t = useTranslations('levelExam');
  const router = useRouter();
  const [screen, setScreen] = useState<Screen>({ kind: 'loading' });

  const show = useCallback((sitting: SittingView, timesUp = false) => {
    setScreen(sitting.status === 'grading' ? { kind: 'waiting', sittingId: sitting.id, timesUp } : { kind: 'sitting', sitting });
  }, []);

  const loadSitting = useCallback(
    async (id: number) => {
      const res = await callApi<SittingView>(sittingUrl(id));
      if (res.ok) show(res.data);
      else setScreen({ kind: 'error' });
    },
    [show]
  );

  const loadNode = useCallback(async () => {
    setScreen({ kind: 'loading' });
    const res = await callApi<ExamNodeView>(`/api/level-exam/${track}/${level}`);
    if (!res.ok) return setScreen({ kind: 'error' });
    const state = res.data.state;
    if (state.status === 'in_progress') return loadSitting(state.sittingId);
    setScreen({ kind: 'overview', node: res.data });
  }, [track, level, loadSitting]);

  useEffect(() => {
    void (sittingId ? loadSitting(sittingId) : loadNode());
  }, [sittingId, loadSitting, loadNode]);

  const backToExam = () => {
    if (sittingId) router.push(`/exam/${track}/${level}`);
    else void loadNode();
  };

  if (screen.kind === 'loading') {
    return (
      <p role="status" className="px-4 py-10 text-center text-text-muted">
        {t('loading')}
      </p>
    );
  }
  if (screen.kind === 'error') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10">
        <Alert variant="destructive" role="alert">
          <AlertDescription>{t('loadFailed')}</AlertDescription>
        </Alert>
      </div>
    );
  }
  if (screen.kind === 'overview') return <ExamOverview track={track} level={level} node={screen.node} onStarted={(s) => show(s)} />;
  if (screen.kind === 'waiting') return <GradingWait sittingId={screen.sittingId} timesUp={screen.timesUp} onUpdate={(s) => show(s)} />;

  const { sitting } = screen;
  if (isGraded(sitting)) return <BlockResult sitting={sitting} onBack={backToExam} />;
  // Leaving a running sitting keeps it running on the server; the tree's node resumes it.
  const exit = () => router.push('/');
  if (sitting.block === 'written') {
    return <WrittenSitting key={sitting.id} sitting={sitting} onTimeUp={() => setScreen({ kind: 'waiting', sittingId: sitting.id, timesUp: true })} onHandedIn={(s) => show(s)} onExit={exit} />;
  }
  return <OralSitting key={sitting.id} sitting={sitting} onChange={(s) => show(s)} onExit={exit} />;
}
