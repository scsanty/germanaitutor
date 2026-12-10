import { NextResponse } from 'next/server';
import { getCurrentUser, type CurrentUser } from './session';
import type { Role } from './roles';

// Task 5: every non-public route starts with one of these guards, before it touches the database:
//   const user = await guardUser();
//   if (user instanceof Response) return user;
// A signed-out request gets 401 JSON; a signed-in one without the role gets 403 JSON (spec: API routes answer 401 or
// 403 in JSON). They read the real session through getCurrentUser (user_roles and user_status are re-read on every
// request), so a role or a disabled account takes effect at once. app/api/routeGuards.test.ts walks every route file.

const NO_STORE = { 'Cache-Control': 'no-store' };

function refuse(status: 401 | 403): NextResponse {
  return NextResponse.json({ error: status === 401 ? 'unauthorized' : 'forbidden' }, { status, headers: NO_STORE });
}

export async function guardUser(): Promise<CurrentUser | NextResponse> {
  const user = await getCurrentUser();
  return user ?? refuse(401);
}

// Preflight S8: adminGuard('owner') for system settings, users, invites, badges, certificates, legal texts, the backup
// and the reset; adminGuard('content_admin') for content; adminGuard(['owner', 'content_admin']) (either role) for the
// notifications.
export async function adminGuard(role: Role | readonly Role[]): Promise<CurrentUser | NextResponse> {
  const user = await getCurrentUser();
  if (!user) return refuse(401);
  const allowed = typeof role === 'string' ? [role] : role;
  return allowed.some((r) => user.roles.includes(r)) ? user : refuse(403);
}
