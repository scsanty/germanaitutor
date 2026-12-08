import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { delayedResponse } from '@/test/delayedResponse';
import { axe, expectNoViolations } from '@/test/axe';
import { BadgeSettingsAdmin, FUNNEL_COMMAND } from './BadgeSettingsAdmin';
import { CertificatesAdmin } from './CertificatesAdmin';

const JSON_HEADERS = { 'Content-Type': 'application/json' };
const KEY1 = { kid: 'key-1', fingerprint: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' };
const KEY2 = { kid: 'key-2', fingerprint: 'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB' };
const UNSET = { publicBaseUrl: null, effectiveBaseUrl: 'http://localhost:3000', key: KEY1, previousKeys: 0 };

function stubFetch(routes: Record<string, (init?: RequestInit) => Promise<unknown>>) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    const route = routes[`${init?.method ?? 'GET'} ${url}`];
    if (!route) throw new Error(`Unexpected fetch: ${init?.method ?? 'GET'} ${url}`);
    return route(init);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('BadgeSettingsAdmin', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('warns while the URL is unset, saves it, and shows the fixed Funnel command', async () => {
    const fetchMock = stubFetch({
      'GET /api/admin/badges': () => delayedResponse(UNSET),
      'PUT /api/admin/badges': () => delayedResponse({ ...UNSET, publicBaseUrl: 'https://nadoch.tail.ts.net', effectiveBaseUrl: 'https://nadoch.tail.ts.net' }),
    });
    const { container } = render(<BadgeSettingsAdmin />);
    expect(await screen.findByText(/certificates show http:\/\/localhost:3000/)).toBeInTheDocument();
    expect(FUNNEL_COMMAND).toBe('tailscale funnel --bg --set-path /badges http://127.0.0.1:3000/badges');
    expect(screen.getByText(FUNNEL_COMMAND)).toBeInTheDocument();
    expectNoViolations(await axe(container));

    fireEvent.change(screen.getByLabelText('Public base URL'), { target: { value: 'https://nadoch.tail.ts.net/' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save URL' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Saved.');
    expect(fetchMock).toHaveBeenCalledWith('/api/admin/badges', { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ publicBaseUrl: 'https://nadoch.tail.ts.net/' }) });
    expect(screen.queryByText(/certificates show http:\/\/localhost:3000/)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Public base URL')).toHaveValue('https://nadoch.tail.ts.net');
  });

  it('shows a save error', async () => {
    stubFetch({
      'GET /api/admin/badges': () => delayedResponse(UNSET),
      'PUT /api/admin/badges': () => delayedResponse({ error: 'The public base URL must be an http(s) URL' }, { ok: false, status: 400 }),
    });
    render(<BadgeSettingsAdmin />);
    await screen.findByText(KEY1.fingerprint);
    fireEvent.change(screen.getByLabelText('Public base URL'), { target: { value: 'nope' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save URL' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('must be an http(s) URL'));
  });

  it('asks for confirmation before rotating, then shows the new fingerprint', async () => {
    const fetchMock = stubFetch({
      'GET /api/admin/badges': () => delayedResponse(UNSET),
      'POST /api/admin/badges': () => delayedResponse({ ...UNSET, key: KEY2, previousKeys: 1 }),
    });
    render(<BadgeSettingsAdmin />);
    expect(await screen.findByText(KEY1.fingerprint)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Rotate key' }));
    expect(screen.getByText(/existing certificates keep verifying/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Rotate key' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm rotate' }));
    expect(await screen.findByText(KEY2.fingerprint)).toBeInTheDocument();
    expect(screen.queryByText(KEY1.fingerprint)).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/admin/badges', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ rotate: true }) });
  });

  it('says the key is created with the first certificate, with nothing to rotate', async () => {
    stubFetch({ 'GET /api/admin/badges': () => delayedResponse({ ...UNSET, key: null }) });
    render(<BadgeSettingsAdmin />);
    expect(await screen.findByText(/created when the first certificate is issued/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rotate key' })).not.toBeInTheDocument();
  });
});

describe('CertificatesAdmin', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lists the certificates with their PDF and verify links', async () => {
    stubFetch({
      'GET /api/admin/exams/certificates': () =>
        delayedResponse([
          { id: 'c-1', level: 'B1', holderName: 'Anna', issuedAt: '2026-12-01T10:00:00.000Z', writtenPercent: 81, oralPercent: 74, pdfUrl: '/api/certificates/c-1/pdf', verifyUrl: 'https://n.ts.net/badges/verify/c-1' },
        ]),
    });
    render(<CertificatesAdmin />);
    expect(await screen.findByText('Anna')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'PDF for c-1' })).toHaveAttribute('href', '/api/certificates/c-1/pdf');
    expect(screen.getByRole('link', { name: 'Verify page for c-1' })).toHaveAttribute('href', 'https://n.ts.net/badges/verify/c-1');
  });

  it('says when there are none', async () => {
    stubFetch({ 'GET /api/admin/exams/certificates': () => delayedResponse([]) });
    render(<CertificatesAdmin />);
    expect(await screen.findByText('No certificates yet.')).toBeInTheDocument();
  });
});
