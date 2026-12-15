import { badRequest, respond, sittingIdOf, sittings, type SittingCtx } from '../../respond';
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

// GET → the sitting; a read past its deadline submits it first (auto-submit).
export async function GET(_request: Request, props: SittingCtx) {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const id = await sittingIdOf(props);
  if (id === null) return badRequest('Invalid sitting id');
  return respond(() => sittings(user.id).get(id));
}
