import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const { redirectMock, listMock } = vi.hoisted(() => ({
  redirectMock: vi.fn(() => {
    throw new Error('NEXT_REDIRECT');
  }),
  listMock: vi.fn(),
}));

vi.mock('next/navigation', () => ({ redirect: redirectMock, notFound: vi.fn() }));
vi.mock('@/lib/auth/session', async () => (await import('@/test/session')).sessionModuleMock());
vi.mock('@/lib/db/client', () => ({ getDb: () => ({}), onCloseDb: () => {} }));
vi.mock('@/lib/services/curriculumAuditService', () => ({
  createCurriculumAuditService: () => ({ listFlashcardViolations: listMock }),
}));

import FlashcardViolationsPage from './page';
import { mockSignedIn, mockSignedOut, TEST_ADMIN } from '@/test/session';

describe('FlashcardViolationsPage', () => {
  it('sends a signed-out visitor to sign in', async () => {
    mockSignedOut();
    await expect(FlashcardViolationsPage()).rejects.toThrow('NEXT_REDIRECT');
    expect(redirectMock).toHaveBeenCalledWith('/login?next=%2Fadmin%2Fcurriculum%2Fflashcard-violations');
  });

  it('links each lesson to its edit form', async () => {
    mockSignedIn(TEST_ADMIN);
    listMock.mockReturnValue([
      { lessonId: 'a1-g', title: 'Pronouns', track: 'generic', level: 'A1', skill: 'grammar', flashcardCount: 3 },
    ]);
    render(await FlashcardViolationsPage());
    expect(screen.getByRole('link', { name: 'Pronouns' })).toHaveAttribute(
      'href',
      '/admin/curriculum/lesson/a1-g/edit?track=generic'
    );
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('says so when there are none', async () => {
    mockSignedIn(TEST_ADMIN);
    listMock.mockReturnValue([]);
    render(await FlashcardViolationsPage());
    expect(screen.getByText('None — every flashcard is in a vocabulary lesson.')).toBeInTheDocument();
  });
});
