import { badRequest, isId, readBody, respond, sittingIdOf, sittings, type SittingCtx } from '../../../respond';
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

// POST { partId } → the part opened (its attempt, view and last draft).
// POST { attemptId, answers } → the part submitted; returns the sitting.
export async function POST(request: Request, props: SittingCtx) {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const id = await sittingIdOf(props);
  const body = await readBody(request);
  if (id === null || !body) return badRequest('A sitting id and a body are required');
  if (typeof body.partId === 'string' && body.partId) {
    const partId = body.partId;
    return respond(() => sittings(user.id).openPart(id, partId));
  }
  if (isId(body.attemptId) && 'answers' in body) {
    const { attemptId, answers } = body;
    return respond(() => sittings(user.id).submitPart(id, attemptId, answers));
  }
  return badRequest('Send { partId } or { attemptId, answers }');
}

// PUT { attemptId, draft } → the draft saved (S8: every 10 s; auto-submit takes the last one).
export async function PUT(request: Request, props: SittingCtx) {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const id = await sittingIdOf(props);
  const body = await readBody(request);
  if (id === null || !body || !isId(body.attemptId) || !('draft' in body)) return badRequest('attemptId and draft are required');
  const { attemptId, draft } = body;
  return respond(() => sittings(user.id).saveDraft(id, attemptId, draft));
}
