import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockRedirect } = vi.hoisted(() => ({
  mockRedirect: vi.fn(() => {
    throw new Error('NEXT_REDIRECT');
  }),
}));
vi.mock('next/navigation', () => ({
  redirect: mockRedirect,
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
}));
vi.mock('@/lib/auth/session', async () => (await import('@/test/session')).sessionModuleMock());
vi.mock('@/components/admin/PracticePoolList', () => ({ PracticePoolList: () => null }));

import PracticeReviewPage from './page';
import { mockSignedIn, mockSignedOut, TEST_ADMIN } from '@/test/session';

describe('Practice review page', () => {
  beforeEach(() => {
    mockRedirect.mockClear();
  });

  it('sends a signed-out visitor to sign in', async () => {
    mockSignedOut();
    await expect(PracticeReviewPage()).rejects.toThrow('NEXT_REDIRECT');
    expect(mockRedirect).toHaveBeenCalledWith('/login?next=%2Fadmin%2Fpractice-review');
  });

  it('is not found for a signed-in student (roles replace the admin password)', async () => {
    mockSignedIn({ id: 's', roles: ['student'] });
    await expect(PracticeReviewPage()).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('renders the review list for an admin', async () => {
    mockSignedIn(TEST_ADMIN);
    expect(await PracticeReviewPage()).toBeTruthy();
  });
});
