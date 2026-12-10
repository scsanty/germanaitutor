import { describe, it, expect, vi, beforeEach } from 'vitest';
vi.mock('@/lib/auth/session', async () => (await import('@/test/session')).sessionModuleMock());

const { mockRedirect, mockGetProfile } = vi.hoisted(() => ({
  mockRedirect: vi.fn(),
  mockGetProfile: vi.fn(),
}));
vi.mock('next/navigation', () => ({ redirect: mockRedirect, notFound: vi.fn() }));
vi.mock('@/lib/db/client', () => ({ getDb: () => ({}), onCloseDb: () => {} }));
vi.mock('@/lib/services/profileService', () => ({
  createProfileService: () => ({ getProfile: mockGetProfile }),
}));
vi.mock('@/components/placement/PlacementPage', () => ({ PlacementPage: () => null }));

import Placement from './page';
import { mockSignedIn } from '@/test/session';

mockSignedIn({ id: 'u1', roles: ['student'] });

describe('Placement page', () => {
  beforeEach(() => {
    mockRedirect.mockClear();
  });

  it('sends a student who has not finished onboarding to onboarding', async () => {
    mockGetProfile.mockReturnValue({ onboardingComplete: false });
    await Placement();
    expect(mockRedirect).toHaveBeenCalledWith('/onboarding');
  });

  it('renders the test otherwise', async () => {
    mockGetProfile.mockReturnValue({ onboardingComplete: true });
    expect(await Placement()).toBeTruthy();
    expect(mockRedirect).not.toHaveBeenCalled();
  });
});
