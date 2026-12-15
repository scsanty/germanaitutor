// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { getDb } from '@/lib/db/client';
import { disableUser, enableUser } from '@/lib/services/userAdminService';
import { createTestUser } from '@/test/users';
import { count, makeOwner, useAuthHarness } from '@/test/signupHarness';

let cookieHeader = '';
vi.mock('next/headers', () => ({ headers: async () => new Headers(cookieHeader ? { cookie: cookieHeader } : {}) }));

import { getAuth } from './auth';
import { getCurrentUser } from './session';
import { GET as listUsersRoute } from '@/app/api/admin/users/route';

// A disabled user (spec:145; preflight S17, §6 T3): the same cookie stops working at once, and no new session is
// made by any method.
useAuthHarness('gait-disabled-');

async function signIn(email: string, password: string): Promise<Response> {
  return getAuth().api.signInEmail({ body: { email, password }, asResponse: true });
}
const cookieOf = (res: Response) => res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');

describe('disabling a user', () => {
  it('signs out the same cookie at once: getCurrentUser is null and a route answers 401', async () => {
    const owner = await makeOwner();
    const other = await createTestUser(getDb(), { roles: ['owner', 'student'], email: 'olaf@example.com', password: 'olafs password 1' });
    cookieHeader = cookieOf(await signIn(other.email, 'olafs password 1'));
    expect((await getCurrentUser())?.email).toBe('olaf@example.com');
    expect((await listUsersRoute()).status).toBe(200); // positive control: the Owner's route works for this cookie

    disableUser(getDb(), { actorId: owner.id, userId: other.id });
    expect(await getCurrentUser()).toBeNull();
    expect((await listUsersRoute()).status).toBe(401);
    expect(count('SELECT COUNT(*) AS n FROM session WHERE userId = ?', other.id)).toBe(0);
  });

  it('still counts as signed out if a session row survives (getCurrentUser checks user_status)', async () => {
    const owner = await makeOwner();
    const sam = await createTestUser(getDb(), { email: 'sam@example.com', password: 'sams password 12' });
    cookieHeader = cookieOf(await signIn(sam.email, 'sams password 12'));
    getDb().prepare('INSERT INTO user_status (user_id, disabled_at) VALUES (?, ?)').run(sam.id, new Date().toISOString());
    expect(await getCurrentUser()).toBeNull();
    getDb().prepare('DELETE FROM user_status').run();
    expect((await getCurrentUser())?.id).toBe(sam.id);
    void owner;
  });

  it('refuses a new sign-in with ACCOUNT_DISABLED, and creates no session; enabling lets them in again', async () => {
    const owner = await makeOwner();
    const sam = await createTestUser(getDb(), { email: 'sam@example.com', password: 'sams password 12' });
    disableUser(getDb(), { actorId: owner.id, userId: sam.id });
    const res = await signIn(sam.email, 'sams password 12');
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: 'ACCOUNT_DISABLED' });
    expect(count('SELECT COUNT(*) AS n FROM session WHERE userId = ?', sam.id)).toBe(0);
    // A wrong password still gets the plain answer: being disabled shows only after the password is right.
    expect((await signIn(sam.email, 'wrong password!!')).status).toBe(401);

    enableUser(getDb(), { actorId: owner.id, userId: sam.id });
    expect((await signIn(sam.email, 'sams password 12')).status).toBe(200);
  });

  it('blocks sessions made without a password too (internalAdapter.createSession, as passkeys and links use)', async () => {
    const owner = await makeOwner();
    const sam = await createTestUser(getDb(), { email: 'sam@example.com' });
    disableUser(getDb(), { actorId: owner.id, userId: sam.id });
    const ctx = await getAuth().$context;
    await expect(ctx.internalAdapter.createSession(sam.id)).rejects.toThrow();
    expect(count('SELECT COUNT(*) AS n FROM session WHERE userId = ?', sam.id)).toBe(0);
  });
});
