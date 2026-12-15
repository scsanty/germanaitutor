import { UsersAdmin } from '@/components/admin/UsersAdmin';
import { PAGE_TITLE } from '@/components/admin/adminStyles';
import { requireRolePage } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

// Owner only (spec: Accounts). A signed-out visitor goes to sign in; anyone else gets a 404 (requireRolePage).
export default async function UsersAdminPage() {
  const owner = await requireRolePage('owner', '/admin/users');
  return (
    <div>
      <h1 className={PAGE_TITLE}>Users</h1>
      <UsersAdmin selfId={owner.id} />
    </div>
  );
}
