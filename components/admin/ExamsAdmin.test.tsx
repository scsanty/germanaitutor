import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { delayedResponse } from '@/test/delayedResponse';
import { axe, expectNoViolations } from '@/test/axe';
import { ExamsAdmin, type ExamsAdminFormat } from './ExamsAdmin';

const FORMATS: ExamsAdminFormat[] = [
  { id: 'telc-b1', name: 'telc Deutsch B1' },
  { id: 'telc-b2', name: 'telc Deutsch B2' },
];

const exam = (id: string, kind: string, reviewStatus: string, extra: Record<string, unknown> = {}) => ({
  id,
  formatId: 'telc-b1',
  kind,
  reviewStatus,
  version: '1',
  source: kind === 'generated' ? 'generated' : 'bundled',
  createdAt: '2026-12-01T10:00:00.000Z',
  partIds: ['lesen-1', 'hoeren-1'],
  sittings: 0,
  ...extra,
});
const X1 = exam('telc-b1__x1', 'reserved', 'approved', { sittings: 2 });
const X2 = exam('telc-b1__x2', 'reserved', 'approved');
const GEN = exam('telc-b1__gabc12345', 'generated', 'unreviewed');
const LIST = 'GET /api/admin/exams?formatId=telc-b1';
const JSON_HEADERS = { 'Content-Type': 'application/json' };

function stubFetch(routes: Record<string, (init?: RequestInit) => Promise<unknown>>) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    const route = routes[`${init?.method ?? 'GET'} ${url}`];
    if (!route) throw new Error(`Unexpected fetch: ${init?.method ?? 'GET'} ${url}`);
    return route(init);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const rowOf = (id: string) => screen.getByText(id).closest('tr')!;

describe('ExamsAdmin', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lists the reserved exams and the generated ones of a track and level, with downloads', async () => {
    stubFetch({ [LIST]: () => delayedResponse([X1, X2, GEN]) });
    const { container } = render(<ExamsAdmin formats={FORMATS} />);
    expect(await screen.findByRole('heading', { name: 'Reserved exams (2)' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Generated exams (1)' })).toBeInTheDocument();
    expect(within(rowOf(X1.id)).getByText('approved')).toBeInTheDocument();
    expect(within(rowOf(X1.id)).getByText('2')).toBeInTheDocument();
    expect(within(rowOf(GEN.id)).getByText('unreviewed')).toBeInTheDocument();
    expect(within(rowOf(X1.id)).getByRole('link', { name: `Download ${X1.id} as JSON` })).toHaveAttribute('href', `/api/admin/exams/${X1.id}/export?format=json`);
    expect(within(rowOf(X1.id)).getByRole('link', { name: `Download ${X1.id} as YAML` })).toHaveAttribute('href', `/api/admin/exams/${X1.id}/export?format=yaml`);
    expectNoViolations(await axe(container));
  });

  it('approves a generated exam, and rejects one after saying a rejected exam is never chosen', async () => {
    const lists = [[X1, X2, GEN], [X1, X2, { ...GEN, reviewStatus: 'approved' }], [X1, X2, { ...GEN, reviewStatus: 'rejected' }]];
    const fetchMock = stubFetch({
      [LIST]: () => delayedResponse(lists.shift()),
      [`PATCH /api/admin/exams/${GEN.id}`]: () => delayedResponse({ ok: true }),
    });
    render(<ExamsAdmin formats={FORMATS} />);
    await screen.findByText(GEN.id);
    fireEvent.click(within(rowOf(GEN.id)).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(within(rowOf(GEN.id)).getByText('approved')).toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith(`/api/admin/exams/${GEN.id}`, { method: 'PATCH', headers: JSON_HEADERS, body: JSON.stringify({ status: 'approved' }) });

    fireEvent.click(within(rowOf(GEN.id)).getByRole('button', { name: 'Reject' }));
    expect(within(rowOf(GEN.id)).getByText(/never chosen for a sitting/)).toBeInTheDocument();
    expect(screen.queryByText(/no usable reserved exam/)).not.toBeInTheDocument();
    fireEvent.click(within(rowOf(GEN.id)).getByRole('button', { name: 'Confirm reject' }));
    await waitFor(() => expect(within(rowOf(GEN.id)).getByText('rejected')).toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith(`/api/admin/exams/${GEN.id}`, { method: 'PATCH', headers: JSON_HEADERS, body: JSON.stringify({ status: 'rejected' }) });
  });

  it('warns when rejecting would leave the format with no usable reserved exam', async () => {
    stubFetch({ [LIST]: () => delayedResponse([X1, { ...X2, reviewStatus: 'rejected' }, GEN]) });
    render(<ExamsAdmin formats={FORMATS} />);
    await screen.findByText(X1.id);
    fireEvent.click(within(rowOf(X1.id)).getByRole('button', { name: 'Reject' }));
    expect(within(rowOf(X1.id)).getByText(/leaves telc Deutsch B1 with no usable reserved exam/)).toBeInTheDocument();
    fireEvent.click(within(rowOf(X1.id)).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText(/leaves telc Deutsch B1/)).not.toBeInTheDocument();
  });

  it('shows the upload error naming the missing part', async () => {
    const fetchMock = stubFetch({
      [LIST]: () => delayedResponse([X1]),
      'PUT /api/admin/exams': () => delayedResponse({ error: 'missing part hoeren-3' }, { ok: false, status: 400 }),
    });
    render(<ExamsAdmin formats={FORMATS} />);
    await screen.findByText(X1.id);
    const file = new File(['examId: telc-b1__x1'], 'telc-b1__x1.yaml', { type: 'text/plain' });
    fireEvent.change(screen.getByLabelText('Exam file'), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Upload' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('The upload was rejected: missing part hoeren-3'));
    expect(fetchMock).toHaveBeenCalledWith('/api/admin/exams', {
      method: 'PUT',
      headers: JSON_HEADERS,
      body: JSON.stringify({ format: 'yaml', text: 'examId: telc-b1__x1' }),
    });
  });

  it('replaces an exam and says its sittings will show the new text', async () => {
    const lists = [[X1], [{ ...X1, source: 'uploaded', version: '2' }]];
    stubFetch({
      [LIST]: () => delayedResponse(lists.shift()),
      'PUT /api/admin/exams': () => delayedResponse({ examId: X1.id, created: false, sittings: 2 }),
    });
    render(<ExamsAdmin formats={FORMATS} />);
    await screen.findByText(X1.id);
    fireEvent.change(screen.getByLabelText('Exam file'), { target: { files: [new File(['{}'], 'x1.json')] } });
    fireEvent.click(screen.getByRole('button', { name: 'Upload' }));
    expect(await screen.findByRole('status')).toHaveTextContent(`Replaced ${X1.id}. 2 sittings used this exam; their reviews will show the new text.`);
    await waitFor(() => expect(within(rowOf(X1.id)).getByText('uploaded')).toBeInTheDocument());
  });

  it('views an exam with every part', async () => {
    stubFetch({
      [LIST]: () => delayedResponse([X1]),
      [`GET /api/admin/exams/${X1.id}`]: () =>
        delayedResponse({
          examId: X1.id,
          formatId: 'telc-b1',
          version: '1',
          parts: { 'lesen-2': { taskType: 'passage_questions', content: { passage: 'Ein Bäcker erzählt.', questions: [] }, explanations: [] } },
        }),
    });
    render(<ExamsAdmin formats={FORMATS} />);
    await screen.findByText(X1.id);
    fireEvent.click(within(rowOf(X1.id)).getByRole('button', { name: 'View' }));
    expect(await screen.findByText('Ein Bäcker erzählt.')).toBeInTheDocument();
    expect(screen.getByText('lesen-2')).toBeInTheDocument();
  });
});
