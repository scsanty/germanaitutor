import { describe, it, expect, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderWithIntl } from '@/test/renderWithIntl';
import { delayedResponse } from '@/test/delayedResponse';
import { CurriculumTree } from './CurriculumTree';

const lesson = (over: Record<string, unknown>) => ({
  skill: 'grammar',
  status: 'not_started',
  coveredVia: null,
  locked: false,
  earlierPrerequisites: [],
  branch: 0,
  column: 0,
  row: 0,
  ...over,
});

const TREE = {
  track: 'generic',
  level: 'A1',
  milestones: [
    {
      id: 'm1',
      title: 'Basics',
      description: 'Everyday essentials.',
      rank: 1,
      state: 'open',
      edges: [{ from: 'a1-greet', to: 'a1-sein' }],
      testOut: { status: 'none' },
      lessons: [
        lesson({ id: 'a1-greet', title: 'Saying hello', status: 'complete' }),
        lesson({ id: 'a1-sein', title: 'The verb sein', status: 'in_progress', row: 1 }),
        lesson({ id: 'a1-bye', title: 'Saying goodbye', status: 'covered', coveredVia: 'goethe', branch: 1, column: 1 }),
      ],
    },
    {
      id: 'm2',
      title: 'Talking about the past',
      description: null,
      rank: 2,
      state: 'locked',
      edges: [],
      testOut: { status: 'available' },
      lessons: [
        lesson({
          id: 'a2-perfekt',
          title: 'Perfekt',
          locked: true,
          earlierPrerequisites: [{ id: 'a1-sein', title: 'The verb sein', done: false }],
        }),
      ],
    },
  ],
  exam: { status: 'locked' },
};

function stubTree(response: () => Promise<unknown>) {
  const fetchMock = vi.fn(() => response());
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('CurriculumTree', () => {
  it('shows ranked milestones with their state, progress, lessons, and branches', async () => {
    stubTree(() => delayedResponse(TREE));
    renderWithIntl(<CurriculumTree reloadKey={0} />);

    expect(await screen.findByRole('heading', { name: 'NaDoch! A1' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Basics' })).toBeInTheDocument();
    expect(screen.getByText('Step 1 · Open · 2 of 3 done')).toBeInTheDocument();
    expect(screen.getByText('Step 2 · Locked · 0 of 1 done')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Saying hello' })).toHaveAttribute('href', '/lesson/a1-greet');
    expect(screen.getByText('Covered via Goethe')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'The verb sein' }).closest('li')).toHaveStyle({ gridRow: '2', gridColumn: '1' });
  });

  it('renders a locked lesson without a link, with its earlier prerequisite as a chip', async () => {
    stubTree(() => delayedResponse(TREE));
    renderWithIntl(<CurriculumTree reloadKey={0} />);
    expect(await screen.findByText('Perfekt')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Perfekt' })).not.toBeInTheDocument();
    expect(screen.getByText('Builds on: The verb sein')).toBeInTheDocument();
  });

  it('offers the test-out in each of its states', async () => {
    const withStatus = (testOut: unknown) => ({ ...TREE, milestones: [TREE.milestones[0], { ...TREE.milestones[1], testOut }] });
    stubTree(() => delayedResponse(TREE));
    const { unmount } = renderWithIntl(<CurriculumTree reloadKey={0} />);
    expect(await screen.findByRole('link', { name: 'Test out' })).toHaveAttribute('href', '/milestone/m2/test-out');
    unmount();

    stubTree(() => delayedResponse(withStatus({ status: 'in_progress', answered: 3, total: 16 })));
    const second = renderWithIntl(<CurriculumTree reloadKey={0} />);
    expect(await screen.findByRole('link', { name: 'Resume the test-out (3 of 16)' })).toBeInTheDocument();
    second.unmount();

    stubTree(() => delayedResponse(withStatus({ status: 'cooldown', retryAt: '2026-09-30T10:00:00.000Z' })));
    const third = renderWithIntl(<CurriculumTree reloadKey={0} />);
    expect(await screen.findByText(/Try the test-out again after/)).toBeInTheDocument();
    third.unmount();

    stubTree(() => delayedResponse(withStatus({ status: 'too_few_questions' })));
    renderWithIntl(<CurriculumTree reloadKey={0} />);
    expect(await screen.findByText('Not enough questions to test out')).toBeInTheDocument();
  });

  it('shows the locked exam node after the last milestone, without a link', async () => {
    stubTree(() => delayedResponse(TREE));
    renderWithIntl(<CurriculumTree reloadKey={0} />);
    const heading = await screen.findByRole('heading', { name: 'A1 exam' });
    const last = screen.getByRole('heading', { name: 'Talking about the past' });
    expect(last.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const node = within(screen.getByRole('region', { name: 'A1 exam' }));
    expect(node.getByText('Locked')).toBeInTheDocument();
    expect(node.getByText('Finish every step of this level to take the exam.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /exam/ })).not.toBeInTheDocument();
  });

  it('shows the exam node in each of its states, linking to the exam page', async () => {
    const blocks = (written: unknown, oral: unknown) => [
      { block: 'written', ...(written as object) },
      { block: 'oral', ...(oral as object) },
    ];
    const notYet = { passed: false, retryAt: null };
    const withExam = (exam: unknown) => ({ ...TREE, track: 'telc', level: 'B1', exam });

    stubTree(() => delayedResponse(withExam({ status: 'open', blocks: blocks(notYet, notYet) })));
    const first = renderWithIntl(<CurriculumTree reloadKey={0} />);
    expect(await screen.findByRole('link', { name: 'Take the exam' })).toHaveAttribute('href', '/exam/telc/B1');
    expect(within(screen.getByRole('region', { name: 'B1 exam' })).getByText('Open')).toBeInTheDocument();
    expect(screen.getByText('Written: not yet passed')).toBeInTheDocument();
    expect(screen.getByText('Oral: not yet passed')).toBeInTheDocument();
    first.unmount();

    stubTree(() => delayedResponse(withExam({ status: 'in_progress', block: 'oral', sittingId: 4, phase: 'preparing' })));
    const second = renderWithIntl(<CurriculumTree reloadKey={0} />);
    expect(await screen.findByRole('link', { name: 'Continue the exam' })).toHaveAttribute('href', '/exam/telc/B1');
    expect(within(screen.getByRole('region', { name: 'B1 exam' })).getByText('In progress')).toBeInTheDocument();
    second.unmount();

    // B9 (Task 5): a grading sitting says the results are being prepared, as the exam page does.
    stubTree(() => delayedResponse(withExam({ status: 'in_progress', block: 'written', sittingId: 5, phase: 'grading' })));
    const grading = renderWithIntl(<CurriculumTree reloadKey={0} />);
    expect(await screen.findByRole('link', { name: 'View the exam' })).toHaveAttribute('href', '/exam/telc/B1');
    expect(within(screen.getByRole('region', { name: 'B1 exam' })).getByText('Your results are being prepared')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'B1 exam' })).queryByText('In progress')).not.toBeInTheDocument();
    grading.unmount();

    const retryAt = '2026-09-30T10:00:00.000Z';
    stubTree(() => delayedResponse(withExam({ status: 'cooldown', retryAt, blocks: blocks({ passed: true, retryAt: null }, { passed: false, retryAt }) })));
    const third = renderWithIntl(<CurriculumTree reloadKey={0} />);
    expect(await screen.findByRole('link', { name: 'View the exam' })).toHaveAttribute('href', '/exam/telc/B1');
    expect(screen.getByText('Written: passed')).toBeInTheDocument();
    expect(screen.getByText(/^Oral: retake after /)).toBeInTheDocument();
    third.unmount();

    stubTree(() => delayedResponse(withExam({ status: 'passed', blocks: blocks({ passed: true, retryAt: null }, { passed: true, retryAt: null }) })));
    renderWithIntl(<CurriculumTree reloadKey={0} />);
    expect(await screen.findByRole('link', { name: 'View the exam' })).toHaveAttribute('href', '/exam/telc/B1');
    expect(within(screen.getByRole('region', { name: 'B1 exam' })).getByText('Passed')).toBeInTheDocument();
    expect(screen.getByText('Oral: passed')).toBeInTheDocument();
  });

  it('says when a level has no lessons yet', async () => {
    stubTree(() => delayedResponse({ track: 'telc', level: 'A1', milestones: [], exam: { status: 'locked' } }));
    renderWithIntl(<CurriculumTree reloadKey={0} />);
    expect(await screen.findByText('There are no lessons at this level yet.')).toBeInTheDocument();
  });

  it('shows an error when the tree cannot load', async () => {
    stubTree(() => delayedResponse({}, { ok: false, status: 500 }));
    renderWithIntl(<CurriculumTree reloadKey={0} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load your lessons. Please reload the page.');
  });

  it('renders in German', async () => {
    stubTree(() => delayedResponse(TREE));
    renderWithIntl(<CurriculumTree reloadKey={0} />, 'de');
    expect(await screen.findByRole('heading', { name: 'NaDoch! A1' })).toBeInTheDocument();
    expect(screen.getByText('Stufe 2 · Gesperrt · 0 von 1 erledigt')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Per Test überspringen' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Prüfung A1' })).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Prüfung A1' })).getByText('Gesperrt')).toBeInTheDocument();
  });
});
