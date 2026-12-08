import { badRequest, respond, sittingIdOf, sittings, type SittingCtx } from '../../../respond';

export const dynamic = 'force-dynamic';

// POST → the student ends the block early: what is answered is submitted and graded; returns the sitting.
export async function POST(_request: Request, props: SittingCtx) {
  const id = await sittingIdOf(props);
  if (id === null) return badRequest('Invalid sitting id');
  return respond(() => sittings().finish(id));
}
