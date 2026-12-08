import { badRequest, respond, sittingIdOf, sittings, type SittingCtx } from '../../respond';

export const dynamic = 'force-dynamic';

// GET → the sitting; a read past its deadline submits it first (auto-submit).
export async function GET(_request: Request, props: SittingCtx) {
  const id = await sittingIdOf(props);
  if (id === null) return badRequest('Invalid sitting id');
  return respond(() => sittings().get(id));
}
