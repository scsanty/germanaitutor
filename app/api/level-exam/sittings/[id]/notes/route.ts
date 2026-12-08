import { badRequest, readBody, respond, sittingIdOf, sittings, type SittingCtx } from '../../../respond';

export const dynamic = 'force-dynamic';

// PUT { notes } → the oral preparation notes saved on the sitting.
export async function PUT(request: Request, props: SittingCtx) {
  const id = await sittingIdOf(props);
  const body = await readBody(request);
  if (id === null || !body || typeof body.notes !== 'string') return badRequest('notes are required');
  const { notes } = body;
  return respond(() => sittings().saveNotes(id, notes));
}
