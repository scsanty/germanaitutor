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
vi.mock('@/components/ActiveProviderBanner', () => ({ ActiveProviderBanner: () => null }));
vi.mock('@/components/home/HomeScreen', () => ({ HomeScreen: () => null }));
vi.mock('@/components/home/HomeIntro', () => ({ HomeIntro: () => null }));

import Home from './page';
import { mockSignedIn, mockSignedOut } from '@/test/session';

mockSignedIn({ id: 'u1', roles: ['student'] });

describe('Home page', () => {
  beforeEach(() => {
    mockRedirect.mockClear();
  });

  it('sends a signed-out visitor (an expired cookie past the proxy) to sign in first (S5)', async () => {
    mockSignedOut();
    try {
      await Home().catch(() => undefined); // the mocked redirect returns, so the page goes on without a user
      expect(mockRedirect).toHaveBeenNthCalledWith(1, '/login');
      expect(mockGetProfile).not.toHaveBeenCalled();
    } finally {
      mockSignedIn({ id: 'u1', roles: ['student'] });
    }
  });

  it('redirects to onboarding when onboarding is incomplete', async () => {
    mockGetProfile.mockReturnValue({ onboardingComplete: false });
    await Home();
    expect(mockRedirect).toHaveBeenCalledWith('/onboarding');
  });

  it('renders home content when onboarding is complete', async () => {
    mockGetProfile.mockReturnValue({ onboardingComplete: true });
    const result = await Home();
    expect(result).toBeTruthy();
  });
});
