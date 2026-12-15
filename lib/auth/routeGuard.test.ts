// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/auth/session', async () => (await import('@/test/session')).sessionModuleMock());

import { mockSignedIn, mockSignedOut } from '@/test/session';
import { adminGuard, guardUser } from './routeGuard';

const statusOf = (r: unknown) => (r instanceof Response ? r.status : 'user');

describe('route guards', () => {
  it('guardUser: 401 JSON signed out, the user when signed in', async () => {
    mockSignedOut();
    const refused = await guardUser();
    expect(statusOf(refused)).toBe(401);
    expect(await (refused as Response).json()).toEqual({ error: 'unauthorized' });
    expect((refused as Response).headers.get('cache-control')).toBe('no-store');
    mockSignedIn({ id: 'u1', roles: ['student'] });
    expect(await guardUser()).toMatchObject({ id: 'u1' });
  });

  it('adminGuard: 401 signed out, 403 without the role, the user with it', async () => {
    mockSignedOut();
    expect(statusOf(await adminGuard('owner'))).toBe(401);
    mockSignedIn({ id: 's', roles: ['student'] });
    const forbidden = await adminGuard('content_admin');
    expect(statusOf(forbidden)).toBe(403);
    expect(await (forbidden as Response).json()).toEqual({ error: 'forbidden' });
    mockSignedIn({ id: 'c', roles: ['content_admin', 'student'] });
    expect(await adminGuard('content_admin')).toMatchObject({ id: 'c' });
    expect(statusOf(await adminGuard('owner'))).toBe(403);
  });

  it('adminGuard with several roles accepts any of them', async () => {
    mockSignedIn({ id: 'o', roles: ['owner', 'student'] });
    expect(await adminGuard(['owner', 'content_admin'])).toMatchObject({ id: 'o' });
    mockSignedIn({ id: 'c', roles: ['content_admin', 'student'] });
    expect(await adminGuard(['owner', 'content_admin'])).toMatchObject({ id: 'c' });
    mockSignedIn({ id: 's', roles: ['student'] });
    expect(statusOf(await adminGuard(['owner', 'content_admin']))).toBe(403);
  });
});
