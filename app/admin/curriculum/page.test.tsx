import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const { redirectMock, listTracksMock } = vi.hoisted(() => ({
  redirectMock: vi.fn(() => {
    throw new Error('NEXT_REDIRECT');
  }),
  listTracksMock: vi.fn(),
}));

vi.mock('next/navigation', () => ({ redirect: redirectMock, notFound: vi.fn() }));
vi.mock('@/lib/auth/session', async () => (await import('@/test/session')).sessionModuleMock());
vi.mock('@/lib/db/client', () => ({ getDb: () => ({}), onCloseDb: () => {} }));
vi.mock('@/lib/services/curriculumService', () => ({
  createCurriculumService: () => ({ listTracks: listTracksMock }),
}));

import AdminCurriculumPage from './page';
import { mockSignedIn, mockSignedOut, TEST_ADMIN } from '@/test/session';

describe('AdminCurriculumPage', () => {
  beforeEach(() => {
    redirectMock.mockClear();
  });

  it('sends a signed-out visitor to sign in', async () => {
    mockSignedOut();
    await expect(AdminCurriculumPage()).rejects.toThrow('NEXT_REDIRECT');
    expect(redirectMock).toHaveBeenCalledWith('/login?next=%2Fadmin%2Fcurriculum');
  });

  it('renders track list when authenticated', async () => {
    mockSignedIn(TEST_ADMIN);
    listTracksMock.mockReturnValue([{ track: 'generic', levels: ['A1'] }]);
    const result = await AdminCurriculumPage();
    expect(result).toBeTruthy();
  });

  it('links to the admin tools and the seed exports', async () => {
    mockSignedIn(TEST_ADMIN);
    listTracksMock.mockReturnValue([{ track: 'generic', levels: ['A1'] }]);
    render(await AdminCurriculumPage());
    expect(screen.getByRole('link', { name: 'Download all as seed files (zip)' })).toHaveAttribute(
      'href',
      '/api/admin/curriculum/export'
    );
    expect(screen.getByRole('link', { name: '(export)' })).toHaveAttribute('href', '/api/admin/curriculum/export/generic/A1');
    expect(screen.getByRole('link', { name: 'Placement exam' })).toHaveAttribute('href', '/admin/placement-exam');
    expect(screen.getByRole('link', { name: 'Practice exercises to review' })).toHaveAttribute('href', '/admin/practice-review');
    expect(screen.getByRole('link', { name: 'Exam practice sets' })).toHaveAttribute('href', '/admin/exam-practice');
  });
});
