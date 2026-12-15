import { getDb } from '@/lib/db/client';
import { listPendingInvites } from '@/lib/services/inviteService';
import { isEmailSetUp } from '@/lib/services/mailService';
import { isSignupSwitchOn, listUsers } from '@/lib/services/userAdminService';
import { asOwner, ownerJson } from '../ownerRoute';

export const dynamic = 'force-dynamic';

// GET → { users, invites (pending, no tokens), signup: { open, emailSetUp } }. Owner only.
export async function GET() {
  return asOwner(() => {
    const db = getDb();
    return ownerJson({ users: listUsers(db), invites: listPendingInvites(db), signup: { open: isSignupSwitchOn(db), emailSetUp: isEmailSetUp(db) } });
  });
}
