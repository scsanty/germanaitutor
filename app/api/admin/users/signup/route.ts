import { getDb } from '@/lib/db/client';
import { setSignupOpen } from '@/lib/services/userAdminService';
import { asOwner, ownerJson, readJsonBody } from '../../ownerRoute';

export const dynamic = 'force-dynamic';

// PUT { open: boolean } → { ok }. Open sign-up can only be turned on while email is set up (B9).
export async function PUT(request: Request) {
  return asOwner(async () => {
    const body = await readJsonBody(request);
    if (body instanceof Response) return body;
    if (typeof body.open !== 'boolean') return ownerJson({ error: 'invalid_input', message: 'Send { open: true | false }' }, 400);
    setSignupOpen(getDb(), body.open);
    return ownerJson({ ok: true });
  });
}
