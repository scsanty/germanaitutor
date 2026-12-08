import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { renderWithIntl } from '@/test/renderWithIntl';
import { delayedResponse, type FakeResponse } from '@/test/delayedResponse';
import { axe, expectNoViolations } from '@/test/axe';
import { ShellProvider } from '@/components/shell/ShellContext';
import type { SittingView } from '@/lib/services/examSittingService';
import { at, cooldownState, LESEN, LESEN_RUN, node, oral, SCHREIBEN_RUN, spokenRun, T0, written } from './testFixtures';

const { pushMock } = vi.hoisted(() => ({ pushMock: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: pushMock, refresh: vi.fn() }) }));

import en from '@/messages/en.json';
import de from '@/messages/de.json';
import { ExamOverview } from './ExamOverview';
import { LevelExamPage } from './LevelExamPage';
import { BlockResult } from './BlockResult';
import { WrittenPart } from './WrittenPart';

type Handler = (body: unknown) => Promise<FakeResponse>;
// Routes `METHOD url` to a handler; anything else is a 404. Returns the mock to inspect the calls.
function stubFetch(routes: Record<string, Handler>) {
  const mock = vi.fn((url: string, init?: { method?: string; body?: string }) => {
    const handler = routes[`${init?.method ?? 'GET'} ${url}`];
    return handler ? handler(init?.body ? JSON.parse(init.body) : undefined) : delayedResponse({ error: 'nope' }, { ok: false, status: 404 });
  });
  vi.stubGlobal('fetch', mock);
  return mock;
}
const calls = (mock: ReturnType<typeof stubFetch>, key: string) =>
  mock.mock.calls.filter(([url, init]) => `${init?.method ?? 'GET'} ${url}` === key).map(([, init]) => (init?.body ? JSON.parse(init.body) : undefined));
const tick = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const page = (props: { sittingId?: number } = {}) =>
  renderWithIntl(
    <ShellProvider>
      <LevelExamPage track="telc" level="B1" {...props} />
    </ShellProvider>
  );

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date(T0));
  pushMock.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('wording shared with the tree node', () => {
  it('says "Your results are being prepared" in the same words on the node and the exam page (B9)', () => {
    for (const m of [en, de]) expect(m.levelExam.preparing).toBe(m.tree.examNode.state.grading);
    expect(en.levelExam.title).toBe(en.tree.examNode.title);
    expect(de.levelExam.title).toBe(de.tree.examNode.title);
    for (const m of [en, de]) expect(m.levelExam.lockedHint).toBe(m.tree.examNode.lockedHint);
  });
});

describe('ExamOverview', () => {
  it('shows the format, both blocks with Start, and the rules', async () => {
    const { container } = renderWithIntl(<ExamOverview track="telc" level="B1" node={node()} onStarted={vi.fn()} />);
    expect(screen.getByRole('heading', { level: 1, name: 'B1 exam' })).toBeInTheDocument();
    expect(screen.getByText('telc Deutsch B1')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Start/ })).toHaveLength(2);
    expect(screen.getByText('There is no overtime: when the time is up, your answers are handed in.')).toBeInTheDocument();
    expect(screen.getByText('The oral part starts with 20 minutes of preparation.')).toBeInTheDocument();
    expect(screen.getByText('Written exam: you pass with 60% of the points.')).toBeInTheDocument();
    expect(screen.getByText('Written exam: 150 minutes.')).toBeInTheDocument();
    vi.useRealTimers();
    expectNoViolations(await axe(container));
  });

  it('shows a passed block, a block waiting to retake (with its time), and a locked exam', () => {
    const view = renderWithIntl(<ExamOverview track="telc" level="B1" node={node(cooldownState(at(24 * 60)))} onStarted={vi.fn()} />);
    // The same state wording as the tree's exam node.
    expect(screen.getByText('Waiting to retake')).toBeInTheDocument();
    const writtenBlock = within(screen.getByRole('region', { name: 'Written exam' }));
    expect(writtenBlock.getByText('Passed')).toBeInTheDocument();
    const oralBlock = within(screen.getByRole('region', { name: 'Oral exam' }));
    expect(oralBlock.getByText('You can retake it after Oct 1, 2026, 10:00 AM')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Start/ })).not.toBeInTheDocument();
    view.unmount();

    renderWithIntl(<ExamOverview track="telc" level="B1" node={node({ status: 'locked' })} onStarted={vi.fn()} />);
    expect(screen.getByText('Finish every step of this level to take the exam.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Start/ })).not.toBeInTheDocument();
  });

  it('starts a block, saying the exam is being prepared meanwhile', async () => {
    const started = written();
    const fetchMock = stubFetch({ 'POST /api/level-exam/telc/B1': () => delayedResponse(started, { ms: 50 }) });
    const onStarted = vi.fn();
    renderWithIntl(<ExamOverview track="telc" level="B1" node={node()} onStarted={onStarted} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start Written exam' }));
    expect(await screen.findByText('Preparing your exam…')).toBeInTheDocument();
    await vi.waitFor(() => expect(onStarted).toHaveBeenCalledWith(started));
    expect(calls(fetchMock, 'POST /api/level-exam/telc/B1')).toEqual([{ block: 'written' }]);
  });

  it('shows start errors in an alert, with the admin hint and the retake time in the app language', async () => {
    stubFetch({ 'POST /api/level-exam/telc/B1': () => delayedResponse({ error: 'x', code: 'speech_unavailable' }, { ok: false, status: 409 }) });
    const view = renderWithIntl(<ExamOverview track="telc" level="B1" node={node()} onStarted={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start Oral exam' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('If this keeps happening, ask your admin.');
    view.unmount();

    const retryAt = at(24 * 60);
    stubFetch({ 'POST /api/level-exam/telc/B1': () => delayedResponse({ error: 'x', code: 'exam_cooldown', params: { retryAt } }, { ok: false, status: 400 }) });
    renderWithIntl(<ExamOverview track="telc" level="B1" node={node()} onStarted={vi.fn()} />, 'de');
    fireEvent.click(screen.getByRole('button', { name: 'Starten Schriftliche Prüfung' }));
    const de = await screen.findByRole('alert');
    expect(de).toHaveTextContent('Du kannst diesen Prüfungsteil ab 01.10.2026, 10:00 wiederholen');
    expect(de).not.toHaveTextContent(retryAt);
  });
});

describe('the written sitting', () => {
  const running = (extra: Partial<SittingView> = {}) => written(extra);
  const runningNode = node({ status: 'in_progress', block: 'written', sittingId: 11, phase: 'in_progress' });
  function routes(extra: Record<string, Handler> = {}) {
    return stubFetch({
      'GET /api/level-exam/telc/B1': () => delayedResponse(runningNode),
      'GET /api/level-exam/sittings/11': () => delayedResponse(running()),
      'POST /api/level-exam/sittings/11/part': (body) =>
        delayedResponse((body as { partId: string }).partId === 'lesen-1' ? LESEN_RUN : SCHREIBEN_RUN),
      'PUT /api/level-exam/sittings/11/part': () => delayedResponse({ savedAt: T0 }),
      ...extra,
    });
  }

  it('resumes the running sitting with one block countdown, red in the last 5 minutes', async () => {
    routes();
    page();
    expect(await screen.findByRole('heading', { name: 'Leseverstehen 1' })).toBeInTheDocument();
    expect(screen.getByText('Part 1 of 2')).toBeInTheDocument();
    const timer = screen.getByRole('timer');
    expect(timer).toHaveTextContent('150:00');
    expect(timer.className).not.toContain('text-danger');
    await tick(145 * 60_000 + 1000);
    expect(timer).toHaveTextContent('04:59');
    expect(timer.className).toContain('text-danger');
  });

  it('saves changed drafts every 10 s, and moves between the parts', async () => {
    const fetchMock = routes();
    page();
    fireEvent.click(await screen.findByRole('radio', { name: 'Anna' }));
    expect(calls(fetchMock, 'PUT /api/level-exam/sittings/11/part')).toHaveLength(0);
    await tick(10_000);
    expect(calls(fetchMock, 'PUT /api/level-exam/sittings/11/part')).toEqual([{ attemptId: 101, draft: { type: 'passage_questions', selected: [0, null] } }]);
    // Nothing changed since: no second save.
    await tick(10_000);
    expect(calls(fetchMock, 'PUT /api/level-exam/sittings/11/part')).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Next part' }));
    expect(await screen.findByRole('heading', { name: 'Schriftlicher Ausdruck' })).toBeInTheDocument();
    expect(calls(fetchMock, 'POST /api/level-exam/sittings/11/part')).toEqual([{ partId: 'lesen-1' }, { partId: 'schreiben' }]);
    fireEvent.click(screen.getByRole('button', { name: 'Previous part' }));
    // The part stays mounted (S11): its answer is still there, and it isn't opened again.
    expect(await screen.findByRole('radio', { name: 'Anna' })).toBeChecked();
    expect(calls(fetchMock, 'POST /api/level-exam/sittings/11/part')).toHaveLength(2);
  });

  it('asks before handing in, then saves and hands in, and waits for the results', async () => {
    const fetchMock = routes({ 'POST /api/level-exam/sittings/11/finish': () => delayedResponse(running({ status: 'grading', finishedAt: at(5) })) });
    page();
    fireEvent.click(await screen.findByRole('radio', { name: 'Köln' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hand in the written exam' }));
    const dialog = await screen.findByRole('alertdialog');
    // I2: it says the whole block ends, and how many parts have no answers (Schreiben was never opened).
    expect(dialog).toHaveTextContent('Hand in the whole written exam?');
    expect(dialog).toHaveTextContent('all 2 parts are handed in together');
    expect(dialog).toHaveTextContent('1 part has no answers yet.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Keep working' }));
    expect(calls(fetchMock, 'POST /api/level-exam/sittings/11/finish')).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Hand in the written exam' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Hand in the written exam' }));
    expect(await screen.findByText('Your results are being prepared')).toBeInTheDocument();
    expect(calls(fetchMock, 'PUT /api/level-exam/sittings/11/part')).toEqual([{ attemptId: 101, draft: { type: 'passage_questions', selected: [null, 0] } }]);
    expect(calls(fetchMock, 'POST /api/level-exam/sittings/11/finish')).toHaveLength(1);
    expect(screen.queryByText("Time's up — your answers were handed in")).not.toBeInTheDocument();
  });

  it('does not hand in when the last answers cannot be saved, and offers to try again (I1)', async () => {
    let saveOk = false;
    const fetchMock = routes({
      'PUT /api/level-exam/sittings/11/part': () => (saveOk ? delayedResponse({ savedAt: T0 }) : delayedResponse({ error: 'x' }, { ok: false, status: 500 })),
      'POST /api/level-exam/sittings/11/finish': () => delayedResponse(running({ status: 'grading', finishedAt: at(5) })),
    });
    page();
    fireEvent.click(await screen.findByRole('radio', { name: 'Köln' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hand in the written exam' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Hand in the written exam' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Your latest answers could not be saved, so the exam was not handed in.');
    expect(calls(fetchMock, 'POST /api/level-exam/sittings/11/finish')).toHaveLength(0);
    expect(screen.getByRole('radio', { name: 'Köln' })).toBeChecked();

    saveOk = true;
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Your results are being prepared')).toBeInTheDocument();
    expect(calls(fetchMock, 'PUT /api/level-exam/sittings/11/part').at(-1)).toEqual({ attemptId: 101, draft: { type: 'passage_questions', selected: [null, 0] } });
    expect(calls(fetchMock, 'POST /api/level-exam/sittings/11/finish')).toHaveLength(1);
  });

  // Final review I2: a hand-in during an in-flight interval save waits for it, and the latest answers are stored.
  it('hands in only after an in-flight interval save settles, saving the answers changed meanwhile', async () => {
    const events: string[] = [];
    let release: () => void = () => {};
    let puts = 0;
    const fetchMock = routes({
      'PUT /api/level-exam/sittings/11/part': () => {
        const n = ++puts;
        events.push(`put ${n} sent`);
        if (n > 1) return delayedResponse({ savedAt: T0 }).then((r) => (events.push(`put ${n} done`), r));
        return new Promise<FakeResponse>((resolve) => {
          release = () => resolve({ ok: true, status: 200, json: async () => ({ savedAt: T0 }) });
        }).then((r) => (events.push('put 1 done'), r));
      },
      'POST /api/level-exam/sittings/11/finish': () => {
        events.push('finish');
        return delayedResponse(running({ status: 'grading', finishedAt: at(5) }));
      },
    });
    page();
    fireEvent.click(await screen.findByRole('radio', { name: 'Köln' }));
    await tick(10_000);
    expect(events).toEqual(['put 1 sent']);
    // The interval save is still in flight: a new answer, then hand-in.
    fireEvent.click(screen.getByRole('radio', { name: 'Anna' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hand in the written exam' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Hand in the written exam' }));
    await tick(50);
    expect(events).toEqual(['put 1 sent']);
    await act(async () => release());
    expect(await screen.findByText('Your results are being prepared')).toBeInTheDocument();
    expect(events).toEqual(['put 1 sent', 'put 1 done', 'put 2 sent', 'put 2 done', 'finish']);
    expect(calls(fetchMock, 'PUT /api/level-exam/sittings/11/part').at(-1)).toEqual({ attemptId: 101, draft: { type: 'passage_questions', selected: [0, 0] } });
  });

  it('flushes the drafts at once when the clock reaches zero (I3)', async () => {
    // The deadline is 5 s off the 10 s save cadence, so only the flush at zero can save the last answer.
    const deadlineAt = new Date(Date.parse(at(150)) + 5000).toISOString();
    const fetchMock = routes({
      'GET /api/level-exam/sittings/11': () => delayedResponse(running({ deadlineAt, status: 'in_progress' })),
    });
    page();
    await screen.findByRole('radio', { name: 'Anna' });
    await tick(150 * 60_000 + 1000);
    expect(calls(fetchMock, 'PUT /api/level-exam/sittings/11/part')).toHaveLength(0);
    fireEvent.click(screen.getByRole('radio', { name: 'Köln' }));
    await tick(4500);
    expect(await screen.findByText("Time's up — your answers were handed in")).toBeInTheDocument();
    expect(calls(fetchMock, 'PUT /api/level-exam/sittings/11/part')).toEqual([{ attemptId: 101, draft: { type: 'passage_questions', selected: [null, 0] } }]);
  });

  it('at zero says the answers were handed in, then polls the sitting until the results are ready', async () => {
    let status: SittingView['status'] = 'in_progress';
    const graded = running({ status: 'failed', finishedAt: at(150), result: { score: 10, maxScore: 70, percent: 14, passed: false, modules: [], retryAt: at(150 + 24 * 60), passRatio: 0.6, passBy: 'block' } });
    routes({ 'GET /api/level-exam/sittings/11': () => delayedResponse(status === 'failed' ? graded : running({ status })) });
    page();
    await screen.findByRole('heading', { name: 'Leseverstehen 1' });
    status = 'grading';
    await tick(150 * 60_000);
    expect(await screen.findByText("Time's up — your answers were handed in")).toBeInTheDocument();
    expect(screen.getByText('Your results are being prepared')).toBeInTheDocument();
    status = 'failed';
    await tick(10_000);
    expect(await screen.findByRole('heading', { name: 'Written exam: your result' })).toBeInTheDocument();
    expect(screen.getByText('Not passed')).toBeInTheDocument();
  });

  it('shows "Your results are being prepared" for a sitting that is grading', async () => {
    stubFetch({
      'GET /api/level-exam/telc/B1': () => delayedResponse(node({ status: 'in_progress', block: 'written', sittingId: 11, phase: 'grading' })),
      'GET /api/level-exam/sittings/11': () => delayedResponse(running({ status: 'grading' })),
    });
    page();
    expect(await screen.findByText('Your results are being prepared')).toBeInTheDocument();
    expect(screen.queryByText('Continue the exam')).not.toBeInTheDocument();
  });
});

// Final review Minor 4: a hidden listening part stops playing when the learner moves to another part.
describe('WrittenPart', () => {
  it('pauses its listening player when it becomes inactive', async () => {
    const paused = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (this: HTMLMediaElement) {
      this.dispatchEvent(new Event('pause'));
    });
    vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockReturnValue(false);
    const run = {
      ...LESEN_RUN,
      partId: 'hoeren-1',
      part: { ...LESEN, id: 'hoeren-1', taskType: 'audio_questions' as const, replays: 2 },
      set: { id: 'h', view: { audio: { hash: 'abc', available: true }, questions: [{ question: 'Wo?', options: ['Köln', 'Bonn'] }] } },
    };
    const value = { type: 'audio_questions' as const, selected: [null] };
    const view = (active: boolean) => <WrittenPart run={run} value={value} onChange={() => {}} active={active} disabled={false} />;
    const { rerender } = renderWithIntl(view(true));
    expect(paused).not.toHaveBeenCalled();
    rerender(view(false));
    expect(paused).toHaveBeenCalled();
  });
});

describe('the oral sitting', () => {
  it('prepares with every task sheet and saved notes, begins, then shows the notes beside each speaking part', async () => {
    const begun = oral({ status: 'in_progress', deadlineAt: at(120), notes: 'Kino am Samstag' });
    const fetchMock = stubFetch({
      'GET /api/level-exam/sittings/12': () => delayedResponse(oral()),
      'PUT /api/level-exam/sittings/12/notes': (body) => delayedResponse(body),
      'POST /api/level-exam/sittings/12/begin': () => delayedResponse(begun),
      'POST /api/level-exam/sittings/12/part': () => delayedResponse(spokenRun(1)),
    });
    page({ sittingId: 12 });
    expect(await screen.findByRole('heading', { name: 'Preparation' })).toBeInTheDocument();
    expect(screen.getByRole('timer')).toHaveTextContent('20:00');
    expect(screen.getByText('Situation 1: Sie planen eine Feier.')).toBeInTheDocument();
    expect(screen.getByText('Situation 2: Sie planen eine Feier.')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Your notes' }), { target: { value: 'Kino am Samstag' } });
    await tick(10_000);
    expect(calls(fetchMock, 'PUT /api/level-exam/sittings/12/notes')).toEqual([{ notes: 'Kino am Samstag' }]);

    fireEvent.click(screen.getByRole('button', { name: 'Start the exam' }));
    const notes = await screen.findByRole('region', { name: 'Your notes' });
    expect(screen.getByRole('heading', { level: 1, name: 'Mündlicher Ausdruck 1' })).toBeInTheDocument();
    expect(calls(fetchMock, 'POST /api/level-exam/sittings/12/begin')).toHaveLength(1);
    expect(calls(fetchMock, 'POST /api/level-exam/sittings/12/part')).toEqual([{ partId: 'sprechen-1' }]);
    expect(notes).toHaveTextContent('Kino am Samstag');
    expect(within(notes).queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByText('Part 1 of 2')).toBeInTheDocument();
  });

  it("ends a speaking part when its time is up, on the exam's own endpoint, and runs the next one", async () => {
    const begun = oral({ status: 'in_progress', deadlineAt: at(120) });
    const afterFirst = { ...begun, parts: begun.parts.map((p, i) => (i === 0 ? { ...p, attemptId: 201, submitted: true } : p)) };
    const fetchMock = stubFetch({
      'GET /api/level-exam/sittings/12': () => delayedResponse(begun),
      'POST /api/level-exam/sittings/12/part': (body) => delayedResponse(spokenRun((body as { partId: string }).partId === 'sprechen-1' ? 1 : 2, new Date().toISOString())),
      'POST /api/level-exam/sittings/12/spoken/finish': () => delayedResponse({ turns: [], sitting: afterFirst }),
    });
    page({ sittingId: 12 });
    expect(await screen.findByRole('heading', { level: 1, name: 'Mündlicher Ausdruck 1' })).toBeInTheDocument();
    await tick(5 * 60_000 + 1000);
    expect(await screen.findByRole('heading', { level: 1, name: 'Mündlicher Ausdruck 2' })).toBeInTheDocument();
    expect(calls(fetchMock, 'POST /api/level-exam/sittings/12/spoken/finish')).toEqual([{ attemptId: 201 }]);
    expect(calls(fetchMock, 'POST /api/exam-practice/spoken/finish')).toHaveLength(0);
  });
});

describe('BlockResult', () => {
  const LETTER_GRADE = {
    marks: [],
    criteria: [
      { id: 'aufgabe', grade: 'B' as const, justification: { en: 'Fine.', de: 'Gut.' } },
      { id: 'richtigkeit', grade: 'C' as const, justification: { en: 'Errors.', de: 'Fehler.' } },
    ],
    points: 12,
    maxPoints: 30,
    percent: 40,
    corrected: 'Lieber Ben, danke.',
    summary: { en: 'A short letter.', de: 'Ein kurzer Brief.' },
  };
  function failed(): SittingView {
    const base = written();
    return {
      ...base,
      status: 'failed',
      finishedAt: at(150),
      parts: [
        { ...base.parts[0], attemptId: 101, submitted: true, score: 20 },
        { ...base.parts[1], attemptId: 102, submitted: true, score: 12, review: { rubric: RUBRIC_OF(), result: { attemptId: 102, score: 12, maxScore: 45, overtimeSeconds: 0, review: [], letter: LETTER_GRADE, text: 'Lieber Ben, danke.', taskIndex: 0, tips: [] } } },
      ],
      result: {
        score: 32,
        maxScore: 70,
        percent: 46,
        passed: false,
        retryAt: at(150 + 24 * 60),
        passRatio: 0.6,
        passBy: 'block',
        modules: [
          { skill: 'reading', score: 20, maxScore: 25, percent: 80, passed: true },
          { skill: 'writing', score: 12, maxScore: 45, percent: 27, passed: false },
        ],
        focus: {
          weakParts: [{ partId: 'schreiben', title: { en: 'Writing', de: 'Schriftlicher Ausdruck' }, percent: 27 }],
          mistakes: [
            { categoryId: 'adjective_endings', label: { en: 'Adjective endings', de: 'Adjektivendungen' }, count: 3, example: { wrong: 'ein gute', right: 'eine gute' }, lesson: { id: 'b1-adj', title: 'Adjective endings' }, drillTopic: null },
          ],
        },
      },
    };
  }
  const RUBRIC_OF = () => ({ criteria: [0, 1].map((i) => ({ id: ['aufgabe', 'richtigkeit'][i], name: { en: ['Task completion', 'Formal accuracy'][i], de: 'x' }, points: { A: 15, B: 9, C: 3, D: 0 }, descriptors: { A: 'a', B: 'b', C: 'c', D: 'd' } })) });

  it('shows points per part against the pass mark, the letter feedback, the focus points with links, and the retake time', async () => {
    const { container } = renderWithIntl(<BlockResult sitting={failed()} onBack={vi.fn()} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Written exam: your result' })).toBeInTheDocument();
    expect(screen.getByText('Not passed')).toBeInTheDocument();
    expect(screen.getByText('32 of 70 points (46%)')).toBeInTheDocument();
    expect(screen.getByText('Pass mark: 42 points (60%)')).toBeInTheDocument();
    const parts = within(screen.getByRole('region', { name: 'Points per part' }));
    expect(parts.getByText('20 of 25')).toBeInTheDocument();
    expect(parts.getByText('12 of 45')).toBeInTheDocument();
    // telc counts the block: a module under the mark is not a fail of its own.
    expect(screen.queryByText(/not passed$/)).not.toBeInTheDocument();
    expect(screen.getByText('A short letter.')).toBeInTheDocument();
    const focus = within(screen.getByRole('region', { name: 'What to work on' }));
    expect(focus.getByText('Writing: 27%')).toBeInTheDocument();
    expect(focus.getByRole('link', { name: 'Adjective endings' })).toHaveAttribute('href', '/lesson/b1-adj');
    expect(screen.getByText('You can retake this part after Oct 1, 2026, 12:30 PM.')).toBeInTheDocument();
    expect(screen.queryByText(/certificate and badge/)).not.toBeInTheDocument();
    vi.useRealTimers();
    expectNoViolations(await axe(container));
  });

  it('decides Goethe B1–C1 by skill: each module shows its own pass or fail', () => {
    const s = failed();
    renderWithIntl(<BlockResult sitting={{ ...s, formatId: 'goethe-b1', track: 'goethe', result: { ...s.result!, passBy: 'skill' } }} onBack={vi.fn()} />);
    expect(screen.getByText('Pass mark: 60% in each skill')).toBeInTheDocument();
    expect(screen.getByText('Reading: 80% · passed')).toBeInTheDocument();
    expect(screen.getByText('Writing: 27% · not passed')).toBeInTheDocument();
  });

  it('invites a pass in another track to the NaDoch! exam, but not a NaDoch! pass', () => {
    const s = failed();
    const pass = { ...s, status: 'passed' as const, nadochOpen: true, result: { ...s.result!, passed: true, retryAt: null, focus: undefined } };
    // Final review Minor 5: no invitation while the NaDoch! exam is still locked (the level isn't cleared yet).
    const locked = renderWithIntl(<BlockResult sitting={{ ...pass, nadochOpen: false }} onBack={vi.fn()} />);
    expect(screen.getByText('Passed')).toBeInTheDocument();
    expect(screen.queryByText(/certificate and badge/)).not.toBeInTheDocument();
    locked.unmount();
    const view = renderWithIntl(<BlockResult sitting={pass} onBack={vi.fn()} />);
    expect(screen.getByText('Passed')).toBeInTheDocument();
    expect(screen.getByText('Take the NaDoch! exam at this level for your certificate and badge')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the NaDoch! B1 exam' })).toHaveAttribute('href', '/exam/generic/B1');
    expect(screen.queryByRole('region', { name: 'What to work on' })).not.toBeInTheDocument();
    view.unmount();

    renderWithIntl(<BlockResult sitting={{ ...pass, track: 'generic', formatId: 'generic-b1' }} onBack={vi.fn()} />);
    expect(screen.queryByText(/certificate and badge/)).not.toBeInTheDocument();
  });
});
