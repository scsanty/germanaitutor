// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/auth/session', async () => (await import('@/test/session')).sessionModuleMock());

import { getCurrentUser, requireRole, requireUser, toAuthErrorResponse } from '@/lib/auth/session';
import { mockSignedIn, mockSignedOut } from './session';

describe('the session mock for route tests', () => {
  it('signs in and out, and keeps the real 401/403 mapping', async () => {
    mockSignedOut();
    expect(await getCurrentUser()).toBeNull();
    expect(toAuthErrorResponse(await requireUser().catch((e) => e))?.status).toBe(401);
    mockSignedIn({ id: 'u1', roles: ['student'] });
    expect(await requireUser()).toMatchObject({ id: 'u1', email: 'u1@example.com' });
    expect(toAuthErrorResponse(await requireRole('owner').catch((e) => e))?.status).toBe(403);
    expect(await requireRole('student')).toMatchObject({ id: 'u1' });
  });
});
