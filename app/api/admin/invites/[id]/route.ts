import { getDb } from '@/lib/db/client';
import { revokeInvite } from '@/lib/services/inviteService';
import { asOwner, ownerJson } from '../../ownerRoute';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

// DELETE → { ok }: the link stops working. 404 when the invite is unknown or already used.
export async function DELETE(_request: Request, { params }: Ctx) {
  return asOwner(async () => {
    const { id } = await params;
    if (!revokeInvite(getDb(), id)) return ownerJson({ error: 'not_found', message: 'No pending invite with that id' }, 404);
    return ownerJson({ ok: true });
  });
}
