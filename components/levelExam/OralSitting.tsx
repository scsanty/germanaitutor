'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { SpokenPartRunner } from '@/components/speaking/SpokenPartRunner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import type { PracticeRun } from '@/lib/exam/practiceViews';
import type { PartRun, SittingView } from '@/lib/services/examSittingService';
import { callApi, codeOf, offsetOf, sittingUrl } from './api';
import { OralPrep } from './OralPrep';

// Spec: the oral block. The preparation first (OralPrep), then the speaking parts.
export function OralSitting({ sitting, onChange, onExit }: { sitting: SittingView; onChange: (sitting: SittingView) => void; onExit: () => void }) {
  if (sitting.status === 'preparing') return <OralPrep sitting={sitting} onBegun={onChange} onExit={onExit} />;
  return <OralSpeaking initial={sitting} onChange={onChange} onExit={onExit} />;
}

// The notes from the preparation, read-only beside each speaking part.
function NotesPanel({ notes }: { notes: string | null }) {
  const t = useTranslations('levelExam');
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-1 rounded-xl border border-border px-4 py-3 text-sm">
      <h2 id={id} className="text-xs font-semibold tracking-wide text-text-muted uppercase">
        {t('notes')}
      </h2>
      {notes?.trim() ? (
        <p lang="de" className="whitespace-pre-wrap">
          {notes}
        </p>
      ) : (
        <p className="text-text-muted">{t('noNotes')}</p>
      )}
    </section>
  );
}

// The server neither orders the speaking parts nor times them, so this runs them in order (the first part not
// yet handed in) and ends each one when its minutes are up (`hardStop`). The exam's own spoken endpoints check
// the sitting's deadline (S10), and the clips are kept for the block's grading.
function OralSpeaking({ initial, onChange, onExit }: { initial: SittingView; onChange: (sitting: SittingView) => void; onExit: () => void }) {
  const t = useTranslations('levelExam');
  const [sitting, setSitting] = useState(initial);
  const [run, setRun] = useState<PartRun | null>(null);
  const [failed, setFailed] = useState(false);
  const [offsetMs] = useState(() => offsetOf(initial));
  const opening = useRef<string | null>(null);
  const index = sitting.parts.findIndex((p) => !p.submitted);
  const current = index >= 0 ? sitting.parts[index] : null;

  async function open(partId: string) {
    if (opening.current === partId) return;
    opening.current = partId;
    setFailed(false);
    const res = await callApi<PartRun>(sittingUrl(sitting.id, '/part'), { method: 'POST', body: { partId } });
    opening.current = null;
    if (res.ok) return setRun(res.data);
    // Past the 2 h expiry the server has closed the block: show where it stands.
    if (codeOf(res.body) === 'exam_deadline_passed') {
      const now = await callApi<SittingView>(sittingUrl(sitting.id));
      if (now.ok) return onChange(now.data);
    }
    setFailed(true);
  }

  useEffect(() => {
    if (current && run?.partId !== current.partId) void open(current.partId);
  }, [current?.partId]);

  function afterPart(data: unknown) {
    const next = (data as { sitting?: SittingView }).sitting;
    if (!next) return;
    if (next.status !== 'in_progress') return onChange(next);
    setRun(null);
    setSitting(next);
  }

  if (!current) return null;
  if (!run || run.partId !== current.partId) {
    return failed ? (
      <div className="mx-auto max-w-2xl px-4 py-10">
        <Alert variant="destructive" role="alert">
          <AlertDescription className="flex flex-col items-start gap-2">
            {t('openFailed')}
            <Button variant="outline" onClick={() => void open(current.partId)}>
              {t('retry')}
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    ) : (
      <p role="status" className="px-4 py-10 text-center text-text-muted">
        {t('loading')}
      </p>
    );
  }
  const practiceRun: PracticeRun = { ...run, formatId: sitting.formatId, mockId: null };
  return (
    <SpokenPartRunner
      key={run.attemptId}
      run={practiceRun}
      // The exam's finish answers { turns, sitting }, not a practice result.
      onFinished={(data) => afterPart(data)}
      onExit={onExit}
      progress={{ current: index + 1, total: sitting.parts.length }}
      clockOffsetMs={offsetMs}
      endpoints={{ turn: sittingUrl(sitting.id, '/spoken/turn'), finish: sittingUrl(sitting.id, '/spoken/finish') }}
      keepClips
      hardStop
      aside={<NotesPanel notes={sitting.notes} />}
    />
  );
}
