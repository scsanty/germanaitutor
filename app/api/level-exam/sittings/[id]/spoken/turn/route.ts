import { badRequest, isId, readBody, respond, sittingIdOf, sittings, type SittingCtx } from '../../../../respond';

export const dynamic = 'force-dynamic';

// S10: POST { attemptId, clipId } → { turns, state }, once the sitting's deadline is checked.
export async function POST(request: Request, props: SittingCtx) {
  const id = await sittingIdOf(props);
  const body = await readBody(request);
  if (id === null || !body || !isId(body.attemptId) || typeof body.clipId !== 'string' || !body.clipId) return badRequest('attemptId and clipId are required');
  const { attemptId, clipId } = body;
  return respond(() => sittings().spokenTurn(id, attemptId, clipId));
}
