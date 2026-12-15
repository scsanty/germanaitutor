import { getDb } from '@/lib/db/client';
import { createInvite, listPendingInvites } from '@/lib/services/inviteService';
import { asOwner, ownerJson, readJsonBody } from '../ownerRoute';

export const dynamic = 'force-dynamic';

// GET → { invites }: pending invites, without tokens (only the hash is stored).
export async function GET() {
  return asOwner(() => ownerJson({ invites: listPendingInvites(getDb()) }));
}

// POST { email?, roles, expiresInDays? } → 201 { id, url, expiresAt, emailed, emailError? }. The link is shown
// once; it is emailed when an address is given and SMTP is set up.
export async function POST(request: Request) {
  return asOwner(async (owner) => {
    const body = await readJsonBody(request);
    if (body instanceof Response) return body;
    const email = typeof body.email === 'string' ? body.email : null;
    const expiresInDays = body.expiresInDays === undefined ? undefined : Number(body.expiresInDays);
    const created = await createInvite(getDb(), { email, roles: body.roles as never, expiresInDays, createdBy: owner.id });
    return ownerJson(created, 201);
  });
}
