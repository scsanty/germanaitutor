'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { AdminUser } from '@/lib/services/userAdminService';
import { TABLE, TABLE_WRAP, TD, TH } from './adminStyles';

const ROLE_COLUMNS = [
  { id: 'owner', label: 'Owner' },
  { id: 'content_admin', label: 'Content admin' },
] as const;

const when = (iso: string | null) => (iso ? iso.slice(0, 16).replace('T', ' ') : 'Never');

export type UserAction =
  | { kind: 'roles'; user: AdminUser; roles: string[] }
  | { kind: 'disabled'; user: AdminUser; disabled: boolean }
  | { kind: 'delete'; user: AdminUser };

// Admin-only, English. One row per user: roles as checkboxes (Student is always on), status, last sign-in.
// The server enforces every rule (the last Owner, no self-changes); the table only asks.
export function UsersTable({ users, selfId, busy, onAction }: { users: AdminUser[]; selfId: string; busy: boolean; onAction: (a: UserAction) => void }) {
  return (
    <div className={TABLE_WRAP}>
      <table className={TABLE}>
        <thead>
          <tr>
            <th className={TH}>Email</th>
            <th className={TH}>Name</th>
            <th className={TH}>Roles</th>
            <th className={TH}>Status</th>
            <th className={TH}>Last sign-in</th>
            <th className={TH}>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td className={TD}>
                {u.email}
                {u.id === selfId && <span className="ml-1 text-text-muted">(you)</span>}
              </td>
              <td className={TD}>{u.name}</td>
              <td className={TD}>
                <div className="flex flex-wrap gap-x-3">
                  {ROLE_COLUMNS.map((r) => (
                    <label key={r.id} className="flex min-h-11 items-center gap-1.5 whitespace-nowrap">
                      <input
                        type="checkbox"
                        className="size-4"
                        aria-label={`${r.label} for ${u.email}`}
                        checked={u.roles.includes(r.id)}
                        disabled={busy}
                        onChange={(e) =>
                          onAction({ kind: 'roles', user: u, roles: e.target.checked ? [...u.roles, r.id] : u.roles.filter((x) => x !== r.id) })
                        }
                      />
                      {r.label}
                    </label>
                  ))}
                  <label className="flex min-h-11 items-center gap-1.5 whitespace-nowrap text-text-muted">
                    <input type="checkbox" className="size-4" checked disabled aria-label={`Student for ${u.email}`} />
                    Student
                  </label>
                </div>
              </td>
              <td className={TD}>
                <div className="flex flex-wrap gap-1">
                  {u.disabled ? <Badge variant="destructive">Disabled</Badge> : <Badge variant="secondary">Active</Badge>}
                  {!u.verified && <Badge variant="outline">Unverified</Badge>}
                </div>
              </td>
              <td className={`${TD} whitespace-nowrap`}>{when(u.lastSignIn)}</td>
              <td className={TD}>
                {u.id !== selfId && (
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      className="h-11"
                      disabled={busy}
                      aria-label={`${u.disabled ? 'Enable' : 'Disable'} ${u.email}`}
                      onClick={() => onAction({ kind: 'disabled', user: u, disabled: !u.disabled })}
                    >
                      {u.disabled ? 'Enable' : 'Disable'}
                    </Button>
                    <Button variant="destructive" className="h-11" disabled={busy} aria-label={`Delete ${u.email}`} onClick={() => onAction({ kind: 'delete', user: u })}>
                      Delete
                    </Button>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
