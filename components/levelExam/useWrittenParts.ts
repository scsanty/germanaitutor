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

  const change = useCallback((partId: string, value: TaskAnswer) => {
    dirty.current.add(partId);
    setAnswers((a) => ({ ...a, [partId]: value }));
  }, []);

  const runsRef = useRef(runs);
  runsRef.current = runs;
  // Saves every changed answer; false when one could not be saved.
  const save = useCallback(async (): Promise<boolean> => {
    let ok = true;
    for (const partId of [...dirty.current]) {
      const run = runsRef.current[partId];
      if (!run) continue;
      dirty.current.delete(partId);
      const res = await callApi(sittingUrl(sitting.id, '/part'), { method: 'PUT', body: { attemptId: run.attemptId, draft: answersRef.current[partId] } });
      if (res.ok) continue;
      if (codeOf(res.body) === 'exam_deadline_passed') {
        deadline.current();
        return false;
      }
      dirty.current.add(partId);
      ok = false;
    }
    setSaveFailed(!ok);
    return ok;
  }, [sitting.id]);

  useEffect(() => {
    const id = setInterval(() => void save(), DRAFT_MS);
    return () => clearInterval(id);
  }, [save]);

  return { runs, answers, open, change, save, openFailed, saveFailed };
}
