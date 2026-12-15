import type { ReactNode } from 'react';
import { AdminNav } from '@/components/admin/AdminNav';
import { requireRolePage } from '@/lib/auth/session';

// Roles replace the old admin password (Task 5, preflight S8). Every admin page checks its own role too; this check
// covers the client-rendered pages (new and edit lesson) and gives the nav the user's roles, so it links only the
// sections their role opens. Signed out: sign in; signed in without an admin role: 404.
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const admin = await requireRolePage(['owner', 'content_admin'], '/admin/curriculum');
  return (
    <div className="mx-auto w-full min-w-0 max-w-6xl">
      <AdminNav roles={admin.roles} />
      {children}
    </div>
  );
}
