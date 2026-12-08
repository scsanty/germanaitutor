'use client';

import { useEffect, useRef } from 'react';
import { TaskInputs } from '@/components/exam/TaskInputs';
import { LetterTaskInput } from '@/components/writing/LetterTaskInput';
import type { PartRun } from '@/lib/services/examSittingService';
import type { LetterView } from '@/lib/tasks/letter';
import type { SetTaskType, TaskAnswer } from '@/lib/tasks/taskTypes';

// One part of the written block, answered on the page with the practice runner's inputs: the Teil inputs (a
// listening part's player in exam mode with the part's replays) or the timed letter. Inactive parts stay mounted
// but hidden (S11), so a player's replay count and the answers survive Previous and Next. `hidden` doesn't stop
// an <audio>, so a part that becomes inactive pauses its player (final review Minor 4); the play isn't counted
// again on resume.
export function WrittenPart({
  run,
  value,
  onChange,
  active,
  disabled,
}: {
  run: PartRun;
  value: TaskAnswer;
  onChange: (value: TaskAnswer) => void;
  active: boolean;
  disabled: boolean;
}) {
  const type = run.part.taskType as SetTaskType;
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    if (active) return;
    section.current?.querySelectorAll('audio').forEach((audio) => {
      if (!audio.paused) audio.pause();
    });
  }, [active]);
  return (
    <section ref={section} hidden={!active} aria-label={run.part.title.de} className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <p lang="de" className="rounded-xl bg-surface px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap">
        {run.part.instructions}
      </p>
      {value.type === 'letter' ? (
        <LetterTaskInput content={run.set.view as LetterView} value={value} onChange={onChange} timed disabled={disabled} />
      ) : (
        <TaskInputs type={type} view={run.set.view} value={value} onChange={onChange} disabled={disabled} pane="all" audio={{ mode: 'exam', replays: run.part.replays }} />
      )}
    </section>
  );
}
