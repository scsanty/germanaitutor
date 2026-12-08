'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { FocusLayout } from '@/components/focus/FocusLayout';
import { RunnerHeader } from '@/components/exam/RunnerHeader';
import { useCountdown } from '@/components/exam/useCountdown';
import { GermanTextarea } from '@/components/typing/GermanTextarea';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import type { SittingView } from '@/lib/services/examSittingService';
import type { SpokenPartView } from '@/lib/tasks/spoken';
import { callApi, minutesToDeadline, offsetOf, sittingUrl } from './api';
import { DRAFT_MS } from './useWrittenParts';
import { useExamErrorText } from './useExamText';

const NOTES_MAX = 5000;

// Spec (S9): the oral preparation. Every task sheet, the notes (saved every 10 s and before the start), the
// preparation countdown, and "Start the exam". When the preparation time is up the exam begins by itself.
export function OralPrep({ sitting, onBegun, onExit }: { sitting: SittingView; onBegun: (sitting: SittingView) => void; onExit: () => void }) {
  const t = useTranslations('levelExam');
  const tSpeaking = useTranslations('speaking');
  const errorText = useExamErrorText();
  const notesId = useId();
  const [offsetMs] = useState(() => offsetOf(sitting));
  const { secondsLeft, overtime } = useCountdown(sitting.startedAt, minutesToDeadline(sitting), offsetMs);
  const [notes, setNotes] = useState(sitting.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const notesRef = useRef(notes);
  notesRef.current = notes;
  const saved = useRef(sitting.notes ?? '');
  const beginning = useRef(false);

  async function saveNotes(): Promise<void> {
    const text = notesRef.current;
    if (text === saved.current) return;
    const res = await callApi(sittingUrl(sitting.id, '/notes'), { method: 'PUT', body: { notes: text } });
    if (res.ok) saved.current = text;
  }

  // saveNotes reads only refs and the sitting id, so one interval serves the whole preparation.
  useEffect(() => {
    const id = setInterval(() => void saveNotes(), DRAFT_MS);
    return () => clearInterval(id);
  }, [sitting.id]);

  async function begin() {
    if (beginning.current) return;
    beginning.current = true;
    setBusy(true);
    setError(null);
    await saveNotes();
    const res = await callApi<SittingView>(sittingUrl(sitting.id, '/begin'), { method: 'POST' });
    beginning.current = false;
    setBusy(false);
    if (res.ok) return onBegun(res.data);
    setError(errorText(res.body, t('beginFailed')));
  }

  useEffect(() => {
    if (overtime) void begin();
    // Runs once the countdown reaches zero.
  }, [overtime]);

  const title = (partId: string) => sitting.parts.find((p) => p.partId === partId)?.title.de ?? partId;
  const header = <RunnerHeader title={t('prepTitle')} progress={null} secondsLeft={secondsLeft} overtime={false} danger={secondsLeft <= 60} />;

  return (
    <FocusLayout progress={null} confirmExit={false} onExit={() => void saveNotes().then(onExit)} header={header} wide>
      <div className="grid flex-1 gap-6 lg:min-h-0 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:grid-rows-[minmax(0,1fr)]">
        <div className="flex flex-col gap-4 lg:min-h-0 lg:overflow-y-auto lg:pr-2">
          <p className="text-sm text-text-muted">{t('prepIntro')}</p>
          {(sitting.sheets ?? []).map(({ partId, view }) => {
            const sheet = view as SpokenPartView;
            return (
              <section key={partId} aria-label={title(partId)} className="flex flex-col gap-2 rounded-xl bg-surface px-4 py-3 text-sm leading-relaxed">
                <h2 lang="de" className="font-semibold">
                  {title(partId)}
                </h2>
                <p lang="de">{sheet.situation}</p>
                {sheet.materials.map((m) => (
                  <div key={m.title} lang="de" className="flex flex-col gap-1">
                    <h3 className="font-medium">{m.title}</h3>
                    <ul className="list-disc pl-5">
                      {m.points.map((point) => (
                        <li key={point}>{point}</li>
                      ))}
                    </ul>
                  </div>
                ))}
                <p className="text-text-muted">
                  {tSpeaking('partner', { name: sheet.partner.name })}
                </p>
              </section>
            );
          })}
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={notesId} className="font-semibold">
            {t('notes')}
          </label>
          <GermanTextarea id={notesId} value={notes} maxLength={NOTES_MAX} rows={10} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </div>
      <div className="sticky bottom-0 z-[5] mt-4 flex flex-col gap-3 bg-background pt-3 pb-2">
        {error && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <Button size="lg" className="min-h-11 lg:ml-auto" onClick={() => void begin()} disabled={busy}>
          {t('startExam')}
        </Button>
      </div>
    </FocusLayout>
  );
}
