// components/profile/ProfilePage.test.tsx
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderWithIntl } from '@/test/renderWithIntl';

const { refreshMock } = vi.hoisted(() => ({ refreshMock: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: refreshMock, push: vi.fn() }) }));

// The passkey card talks to Better Auth's client; it has its own tests (components/auth/verifyAndPasskeys.test.tsx).
vi.mock('@/components/auth/PasskeyCard', () => ({ PasskeyCard: () => <section aria-label="Passkeys" /> }));

import { ProfilePage } from './ProfilePage';

const PROFILE = {
  displayName: '',
  uiLanguage: 'en',
  activeTrack: 'generic',
  activeLevel: 'A1',
  theme: 'dark',
  soundEnabled: true,
  onboardingComplete: true,
  highestUnlockedLevel: 'B1',
  placementStatus: 'taken',
  unlockNoticeLevel: null,
  onboardingChoicesSaved: true,
  dailyReviewCap: 50,
  updatedAt: '',
};

/**
 * "METHOD url"-keyed fetch stub; individual tests override only what they care
 * about. Keyed by method too, since GET and POST /api/providers differ.
 */
function stubProfileRoutes(profilePatch: Record<string, unknown> = {}, adminAuth: Record<string, unknown> = { authenticated: false }, overrides: Record<string, unknown> = {}) {
  const routes: Record<string, any> = {
    'GET /api/profile': { ok: true, json: async () => ({ ...PROFILE, ...profilePatch }) },
    'GET /api/providers': { ok: true, json: async () => [] },
    'GET /api/level-exam/history': { ok: true, json: async () => ({ sittings: [], certificates: [] }) },
    'GET /api/admin/auth': { ok: true, json: async () => ({ passwordSet: true, ...adminAuth }) },
    'POST /api/providers': { ok: true, json: async () => ({ id: 7 }) },
    'GET /api/providers/7/models': { ok: true, json: async () => [{ id: 'model-a', label: 'Model A' }] },
    'PATCH /api/providers/7': { ok: true, json: async () => ({ id: 7 }) },
    ...overrides,
  };
  const fetchMock = vi.fn((url: string, init?: RequestInit) =>
    Promise.resolve(routes[`${init?.method ?? 'GET'} ${url}`] ?? { ok: true, json: async () => ({}) })
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}


describe('ProfilePage', () => {
  beforeEach(() => {
    stubProfileRoutes();
  });

  it('offers only the unlocked levels', async () => {
    stubProfileRoutes();
    renderWithIntl(<ProfilePage />);
    const levelSelect = await screen.findByLabelText('Level');
    const options = Array.from(levelSelect.querySelectorAll('option')).map((o) => o.textContent);
    expect(options).toEqual(['A1', 'A2', 'B1']);
    expect(screen.getByText('Levels above B1 unlock as you finish lessons or place higher in the placement test.')).toBeInTheDocument();
  });

  it('shows an error when a setting cannot be saved', async () => {
    stubProfileRoutes({}, undefined, { 'PATCH /api/profile': { ok: false, status: 400, json: async () => ({ error: 'Level B1 is locked' }) } });
    renderWithIntl(<ProfilePage />);
    fireEvent.change(await screen.findByLabelText('Level'), { target: { value: 'B1' } });
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('Could not save this setting: Level B1 is locked')
    );
  });

  it('refreshes the page after changing the interface language', async () => {
    stubProfileRoutes({}, undefined, { 'PATCH /api/profile': { ok: true, json: async () => ({ ...PROFILE, uiLanguage: 'de' }) } });
    renderWithIntl(<ProfilePage />);
    fireEvent.change(await screen.findByLabelText('Language'), { target: { value: 'de' } });
    await waitFor(() => expect(refreshMock).toHaveBeenCalled());
  });

  it('shows the best placement result and a retake link', async () => {
    stubProfileRoutes({}, undefined, { 'GET /api/placement': {
        ok: true,
        json: async () => ({
          best: { score: 24, maxScore: 120, placedLevel: 'B1', stopReason: 'five_mistakes', takenAt: '2026-09-24 10:00:00' },
          questionCount: 40,
        }),
      },
    });
    renderWithIntl(<ProfilePage />);
    expect(await screen.findByText('Best result: B1 (24 of 120 points, 2026-09-24)')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Retake the placement test' })).toHaveAttribute('href', '/placement');
  });

  it('offers the placement test when it was never taken', async () => {
    stubProfileRoutes({}, undefined, { 'GET /api/placement': { ok: true, json: async () => ({ best: null, questionCount: 40 }) } });
    renderWithIntl(<ProfilePage />);
    expect(await screen.findByText('You have not taken the placement test yet.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Take the placement test' })).toBeInTheDocument();
  });

  it('shows an error when the profile cannot be loaded', async () => {
    stubProfileRoutes({}, undefined, { 'GET /api/profile': { ok: false, status: 500, json: async () => ({}) } });
    renderWithIntl(<ProfilePage />);
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('Could not load your settings. Please reload the page.')
    );
  });

  it('saves the display name on blur', async () => {
    const fetchMock = stubProfileRoutes({ displayName: 'Anna' });
    renderWithIntl(<ProfilePage />);
    const name = await screen.findByLabelText('Your name');
    fireEvent.change(name, { target: { value: 'Santy' } });
    fireEvent.blur(name);
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: 'Santy' }),
      })
    );
  });
});

describe('ProfilePage exam history', () => {
  const history = {
    sittings: [
      { id: 7, track: 'generic', level: 'A2', block: 'oral', status: 'passed', date: '2026-10-05', score: 18, maxScore: 24 },
      { id: 5, track: 'telc', level: 'B1', block: 'written', status: 'failed', date: '2026-10-01', score: 40, maxScore: 100 },
    ],
    certificates: [{ id: 'c-1', level: 'A2', holderName: 'Anna', issuedAt: '2026-10-05T10:00:00.000Z', writtenPercent: 80, oralPercent: 75 }],
    issuable: [],
  };

  it('lists the sittings with their result links, and the certificates', async () => {
    stubProfileRoutes({}, undefined, { 'GET /api/level-exam/history': { ok: true, json: async () => history } });
    renderWithIntl(<ProfilePage />);
    expect(await screen.findByText('2026-10-05: NaDoch! A2, Oral exam')).toBeInTheDocument();
    expect(screen.getByText('18 of 24 points')).toBeInTheDocument();
    expect(screen.getByText('Passed')).toBeInTheDocument();
    expect(screen.getByText('Not passed')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View the result of NaDoch! A2, Oral exam, 2026-10-05' })).toHaveAttribute('href', '/exam/generic/A2?sitting=7');
    expect(screen.getByRole('link', { name: 'View the result of TELC B1, Written exam, 2026-10-01' })).toHaveAttribute('href', '/exam/telc/B1?sitting=5');
    expect(screen.getByRole('link', { name: 'Download the A2 certificate as a PDF' })).toHaveAttribute('href', '/api/certificates/c-1/pdf');
    expect(screen.getByRole('link', { name: 'Open the A2 badge' })).toHaveAttribute('href', '/badges/verify/c-1');
    // Final review Minor 2: the baked PNG badge (spec §Scope) is a download.
    expect(screen.getByRole('link', { name: 'Download the A2 badge as a PNG image' })).toHaveAttribute('href', '/badges/credentials/c-1.png');
  });

  it('says so when there are no exams, and when the history cannot load', async () => {
    stubProfileRoutes({}, undefined, { 'GET /api/level-exam/history': { ok: true, json: async () => ({ sittings: [], certificates: [] }) } });
    const { unmount } = renderWithIntl(<ProfilePage />);
    expect(await screen.findByText("You haven't taken a level exam yet.")).toBeInTheDocument();
    unmount();
    stubProfileRoutes({}, undefined, { 'GET /api/level-exam/history': { ok: false, json: async () => ({}) } });
    renderWithIntl(<ProfilePage />);
    expect(await screen.findByText('Could not load your exam history.')).toBeInTheDocument();
  });

  it('regenerates a certificate, and asks for a name when it was issued to "NaDoch! learner" (Review Focus 4)', async () => {
    const unnamed = { ...history, certificates: [{ ...history.certificates[0], holderName: 'NaDoch! learner' }] };
    const fetchMock = stubProfileRoutes({}, undefined, {
      'GET /api/level-exam/history': { ok: true, json: async () => unnamed },
      'POST /api/certificates/c-1/regenerate': { ok: true, json: async () => ({ id: 'c-1', level: 'A2', holderName: 'Anna' }) },
    });
    renderWithIntl(<ProfilePage />);
    expect(await screen.findByText('Issued to NaDoch! learner')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Set your name' })).toHaveAttribute('href', '#profile-name');
    expect(document.getElementById('profile-name')).toHaveAccessibleName('Your name');
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate the A2 certificate with your current name' }));
    expect(await screen.findByText('The A2 certificate is up to date.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/certificates/c-1/regenerate', { method: 'POST' });
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/level-exam/history')).toHaveLength(2);
  });

  it('offers to issue a missing certificate, and shows why it failed', async () => {
    const fetchMock = stubProfileRoutes({}, undefined, {
      'GET /api/level-exam/history': { ok: true, json: async () => ({ ...history, certificates: [], issuable: ['B1'] }) },
      'POST /api/certificates': { ok: false, json: async () => ({ error: 'x', code: 'certificate_failed' }) },
    });
    renderWithIntl(<ProfilePage />);
    expect(await screen.findByText("You passed the NaDoch! B1 exam, but its certificate hasn't been issued yet.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Issue the B1 certificate' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The certificate could not be issued right now. Please try again later.');
    expect(fetchMock).toHaveBeenCalledWith('/api/certificates', expect.objectContaining({ method: 'POST', body: JSON.stringify({ level: 'B1' }) }));
  });

  it('shows the passkey card (plan 8 Task 2)', async () => {
    stubProfileRoutes();
    renderWithIntl(<ProfilePage />);
    expect(await screen.findByRole('region', { name: 'Passkeys' })).toBeInTheDocument();
  });
});
