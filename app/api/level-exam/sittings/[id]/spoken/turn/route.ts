import { badRequest, isId, readBody, respond, sittingIdOf, sittings, type SittingCtx } from '../../../../respond';
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

// S10: POST { attemptId, clipId } → { turns, state }, once the sitting's deadline is checked.
export async function POST(request: Request, props: SittingCtx) {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const id = await sittingIdOf(props);
  const body = await readBody(request);
  if (id === null || !body || !isId(body.attemptId) || typeof body.clipId !== 'string' || !body.clipId) return badRequest('attemptId and clipId are required');
  const { attemptId, clipId } = body;
  return respond(() => sittings(user.id).spokenTurn(id, attemptId, clipId));
}
