'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { emptyAnswer } from '@/components/exam/TaskInputs';
import type { PartRun, SittingView } from '@/lib/services/examSittingService';
import type { SetTaskType, TaskAnswer } from '@/lib/tasks/taskTypes';
import { callApi, codeOf, sittingUrl } from './api';

export const DRAFT_MS = 10_000;

// The written block's parts on the client: each opened once (its attempt and last draft), its answer kept here,
// and (S8) every changed answer saved as a draft every 10 s. A refusal past the deadline means the server has
// handed the sitting in (`onDeadline`).
export function useWrittenParts(sitting: SittingView, onDeadline: () => void) {
  const [runs, setRuns] = useState<Record<string, PartRun>>({});
  const [answers, setAnswers] = useState<Record<string, TaskAnswer>>({});
  const [openFailed, setOpenFailed] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const dirty = useRef(new Set<string>());
  const opening = useRef(new Set<string>());
  const deadline = useRef(onDeadline);
  deadline.current = onDeadline;

  const open = useCallback(
    async (partId: string) => {
      if (opening.current.has(partId)) return;
      opening.current.add(partId);
      setOpenFailed(null);
      const res = await callApi<PartRun>(sittingUrl(sitting.id, '/part'), { method: 'POST', body: { partId } });
      opening.current.delete(partId);
      if (!res.ok) {
        if (codeOf(res.body) === 'exam_deadline_passed') return deadline.current();
        return setOpenFailed(partId);
      }
      const run = res.data;
      setAnswers((a) => ({ ...a, [partId]: a[partId] ?? run.draft ?? emptyAnswer(run.part.taskType as SetTaskType, run.set.view) }));
      setRuns((r) => ({ ...r, [partId]: run }));
    },
    [sitting.id]
  );

  // The latest answer per part and a count of its changes, kept synchronously (not on render) so a save always
  // sends the newest value and knows whether it changed while the PUT was in flight.
  const latest = useRef<Record<string, TaskAnswer>>({});
  const edits = useRef<Record<string, number>>({});
  const change = useCallback((partId: string, value: TaskAnswer) => {
    latest.current[partId] = value;
    edits.current[partId] = (edits.current[partId] ?? 0) + 1;
    dirty.current.add(partId);
    setAnswers((a) => ({ ...a, [partId]: value }));
  }, []);

  const runsRef = useRef(runs);
  runsRef.current = runs;
  // One pass over the changed answers; false when one could not be saved. A part stays dirty until its PUT has
  // succeeded with its latest value (final review I2).
  const saveOnce = useCallback(async (): Promise<boolean> => {
    let ok = true;
    for (const partId of [...dirty.current]) {
      const run = runsRef.current[partId];
      if (!run) continue;
      const sentEdits = edits.current[partId];
      const draft = latest.current[partId] ?? answersRef.current[partId];
      const res = await callApi(sittingUrl(sitting.id, '/part'), { method: 'PUT', body: { attemptId: run.attemptId, draft } });
      if (res.ok) {
        if (edits.current[partId] === sentEdits) dirty.current.delete(partId);
        continue;
      }
      if (codeOf(res.body) === 'exam_deadline_passed') {
        deadline.current();
        return false;
      }
      ok = false;
    }
    setSaveFailed(!ok);
    return ok;
  }, [sitting.id]);

  // Every save is chained on the one before, so a hand-in or the time-up flush resolves only after every earlier
  // PUT has settled, and two saves never race.
  const inFlight = useRef<Promise<boolean>>(Promise.resolve(true));
  const save = useCallback((): Promise<boolean> => {
    inFlight.current = inFlight.current.then(saveOnce, saveOnce);
    return inFlight.current;
  }, [saveOnce]);

  useEffect(() => {
    const id = setInterval(() => void save(), DRAFT_MS);
    return () => clearInterval(id);
  }, [save]);

  return { runs, answers, open, change, save, openFailed, saveFailed };
}
