import { badRequest, isId, readBody, respond, sittingIdOf, sittings, type SittingCtx } from '../../../../respond';
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

// S10: POST { attemptId } → { turns, sitting }: the part closed (and graded now, or with the block on a failure).
export async function POST(request: Request, props: SittingCtx) {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const id = await sittingIdOf(props);
  const body = await readBody(request);
  if (id === null || !body || !isId(body.attemptId)) return badRequest('attemptId is required');
  const { attemptId } = body;
  return respond(() => sittings(user.id).spokenFinish(id, attemptId));
}
