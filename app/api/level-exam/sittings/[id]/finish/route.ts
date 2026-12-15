import { badRequest, respond, sittingIdOf, sittings, type SittingCtx } from '../../../respond';
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

// POST → the student ends the block early: what is answered is submitted and graded; returns the sitting.
export async function POST(_request: Request, props: SittingCtx) {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const id = await sittingIdOf(props);
  if (id === null) return badRequest('Invalid sitting id');
  return respond(() => sittings(user.id).finish(id));
}
