import { describe, it, expect, vi, beforeEach } from 'vitest';
vi.mock('@/lib/auth/session', async () => (await import('@/test/session')).sessionModuleMock());

const { mockRedirect, mockNotFound, mockGetProfile } = vi.hoisted(() => ({
  mockRedirect: vi.fn(),
  mockNotFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
  mockGetProfile: vi.fn(),
}));
vi.mock('next/navigation', () => ({ redirect: mockRedirect, notFound: mockNotFound }));
vi.mock('@/lib/db/client', () => ({ getDb: () => ({}), onCloseDb: () => {} }));
vi.mock('@/lib/services/profileService', () => ({ createProfileService: () => ({ getProfile: mockGetProfile }) }));
vi.mock('@/components/levelExam/LevelExamPage', () => ({ LevelExamPage: () => null }));

import ExamPage from './page';
import { mockSignedIn } from '@/test/session';

mockSignedIn({ id: 'u1', roles: ['student'] });

const props = (track: string, level: string, sitting?: string) => ({
  params: Promise.resolve({ track, level }),
  searchParams: Promise.resolve(sitting ? { sitting } : {}),
});

describe('Exam page', () => {
  beforeEach(() => {
    mockRedirect.mockClear();
    mockGetProfile.mockReturnValue({ onboardingComplete: true });
  });

  it('renders the exam of a track and an uppercase level, with an optional sitting', async () => {
    const page = (await ExamPage(props('telc', 'B1'))) as { props: Record<string, unknown> };
    expect(page.props).toEqual({ track: 'telc', level: 'B1', sittingId: undefined });
    const withSitting = (await ExamPage(props('generic', 'A2', '12'))) as { props: Record<string, unknown> };
    expect(withSitting.props).toMatchObject({ track: 'generic', level: 'A2', sittingId: 12 });
    const badSitting = (await ExamPage(props('generic', 'A2', 'x'))) as { props: Record<string, unknown> };
    expect(badSitting.props.sittingId).toBeUndefined();
  });

  it('is not found for an unknown track or a lower-case level (S19)', async () => {
    await expect(ExamPage(props('cambridge', 'B1'))).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(ExamPage(props('telc', 'b1'))).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('sends a student who has not finished onboarding to onboarding', async () => {
    mockGetProfile.mockReturnValue({ onboardingComplete: false });
    await ExamPage(props('telc', 'B1'));
    expect(mockRedirect).toHaveBeenCalledWith('/onboarding');
  });
});
