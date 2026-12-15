import { describe, it, expect, vi } from 'vitest';
vi.mock('@/lib/auth/session', async () => (await import('@/test/session')).sessionModuleMock());

const { mockGetProfile, mockGetActiveConnection } = vi.hoisted(() => ({
  mockGetProfile: vi.fn(),
  mockGetActiveConnection: vi.fn(),
}));
vi.mock('@/lib/db/client', () => ({ getDb: () => ({}), onCloseDb: () => {} }));
vi.mock('@/lib/crypto/keyfile', () => ({ defaultKeyFilePath: () => '/tmp/unused.key' }));
vi.mock('@/lib/services/profileService', () => ({
  createProfileService: () => ({ getProfile: mockGetProfile }),
}));
vi.mock('@/lib/services/providerService', () => ({
  createProviderService: () => ({ getActiveConnection: mockGetActiveConnection }),
}));
vi.mock('@/components/onboarding/OnboardingWizard', () => ({ OnboardingWizard: () => null }));

import OnboardingPage from './page';
import { mockSignedIn } from '@/test/session';

mockSignedIn({ id: 'u1', roles: ['student'] });

describe('Onboarding page', () => {
  it('resumes at the placement step when choices are saved and the provider works', async () => {
    mockGetProfile.mockReturnValue({ onboardingChoicesSaved: true });
    mockGetActiveConnection.mockReturnValue({ lastValidatedStatus: 'valid' });
    expect((await OnboardingPage()).props).toEqual({ initialStep: 'placement' });
  });

  it('resumes at the placement step when the active connection is failing, not just valid', async () => {
    mockGetProfile.mockReturnValue({ onboardingChoicesSaved: true });
    mockGetActiveConnection.mockReturnValue({ lastValidatedStatus: 'failing' });
    expect((await OnboardingPage()).props).toEqual({ initialStep: 'placement' });
  });

  it('starts from the welcome step when the choices were never saved', async () => {
    mockGetProfile.mockReturnValue({ onboardingChoicesSaved: false });
    mockGetActiveConnection.mockReturnValue({ lastValidatedStatus: 'valid' });
    expect((await OnboardingPage()).props).toEqual({ initialStep: 'welcome' });
  });

  it('starts from the welcome step when there is no working provider', async () => {
    mockGetProfile.mockReturnValue({ onboardingChoicesSaved: true });
    mockGetActiveConnection.mockReturnValue(null);
    expect((await OnboardingPage()).props).toEqual({ initialStep: 'welcome' });
  });

  it('starts from the welcome step when the connection was never validated or failed a re-test', async () => {
    mockGetProfile.mockReturnValue({ onboardingChoicesSaved: true });
    mockGetActiveConnection.mockReturnValue({ lastValidatedStatus: 'invalid' });
    expect((await OnboardingPage()).props).toEqual({ initialStep: 'welcome' });
  });
});
