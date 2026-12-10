import { getDb } from '@/lib/db/client';
import { deleteUser } from '@/lib/services/accountService';
import { disableUser, enableUser, setRoles } from '@/lib/services/userAdminService';
import { asOwner, ownerJson, readJsonBody } from '../../ownerRoute';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

// PATCH { roles?: Role[], disabled?: boolean } → { ok, roles? }. Student is always kept; the last Owner can't be
// demoted or disabled; nobody adds roles to themselves or disables themselves (userAdminService).
export async function PATCH(request: Request, { params }: Ctx) {
  return asOwner(async (owner) => {
    const body = await readJsonBody(request);
    if (body instanceof Response) return body;
    const { id } = await params;
    const hasRoles = 'roles' in body;
    const hasDisabled = typeof body.disabled === 'boolean';
    if (!hasRoles && !hasDisabled) return ownerJson({ error: 'invalid_input', message: 'Send { roles } or { disabled }' }, 400);
    const db = getDb();
    const roles = hasRoles ? setRoles(db, { actorId: owner.id, userId: id, roles: body.roles }) : undefined;
    if (body.disabled === true) disableUser(db, { actorId: owner.id, userId: id });
    if (body.disabled === false) enableUser(db, { actorId: owner.id, userId: id });
    return ownerJson(roles ? { ok: true, roles } : { ok: true });
  });
}

// DELETE → { ok }. Cascades like account deletion; the last Owner is refused.
export async function DELETE(_request: Request, { params }: Ctx) {
  return asOwner(async () => {
    const { id } = await params;
    deleteUser(getDb(), id);
    return ownerJson({ ok: true });
  });
}
