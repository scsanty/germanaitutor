'use client';

import { useCallback, useEffect, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import type { PendingInvite } from '@/lib/services/inviteService';
import type { AdminUser } from '@/lib/services/userAdminService';
import { BTN, HINT } from './adminStyles';
import { InviteDialog } from './InviteDialog';
import { UsersTable, type UserAction } from './UsersTable';

type Data = { users: AdminUser[]; invites: PendingInvite[]; signup: { open: boolean; emailSetUp: boolean } };

async function send(method: string, url: string, body?: unknown): Promise<string | null> {
  const res = await fetch(url, {
    method,
    ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  if (res.ok) return null;
  const data = (await res.json().catch(() => ({}))) as { message?: string };
  return data.message ?? `The change failed (${res.status})`;
}

// Admin-only, English (Owner only; the page and every route check the role on the server). Spec: the users
// table, Invite (a dialog with the link), pending invites, and the open sign-up switch.
export function UsersAdmin({ selfId }: { selfId: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [inviting, setInviting] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/users');
      if (!res.ok) throw new Error(String(res.status));
      setData((await res.json()) as Data);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function run(method: string, url: string, body?: unknown) {
    setBusy(true);
    setError(null);
    try {
      const failure = await send(method, url, body);
      if (failure) setError(failure);
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function act(a: UserAction) {
    const url = `/api/admin/users/${encodeURIComponent(a.user.id)}`;
    if (a.kind === 'roles') return run('PATCH', url, { roles: a.roles });
    if (a.kind === 'disabled') return run('PATCH', url, { disabled: a.disabled });
    if (window.confirm(`Delete ${a.user.email}? Their account and all their learning data are removed. This cannot be undone.`)) return run('DELETE', url);
  }

  if (loadFailed) return <Alert variant="destructive"><AlertDescription>The users could not be loaded.</AlertDescription></Alert>;
  if (!data) return <p className={HINT}>Loading…</p>;
  const { signup } = data;

  return (
    <div className="flex flex-col gap-6">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <section className="flex flex-col gap-2">
        <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
          <Switch
            checked={signup.open}
            disabled={busy || (!signup.open && !signup.emailSetUp)}
            onCheckedChange={(open) => run('PUT', '/api/admin/users/signup', { open })}
          />
          Open sign-up
        </label>
        <p className={HINT}>
          {signup.emailSetUp
            ? 'When on, anyone can create a Student account at /signup and must verify their email.'
            : 'Open sign-up needs email (SMTP) to verify addresses. Set it up in Settings first.'}
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Pending invites</h2>
          <Button className={BTN} onClick={() => setInviting(true)}>Invite</Button>
        </div>
        {data.invites.length === 0 ? (
          <p className={HINT}>No pending invites.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {data.invites.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
                <span>
                  {i.email ?? 'Any address'} · {i.roles.join(', ')} · expires {i.expiresAt.slice(0, 10)}
                </span>
                <Button variant="outline" className="h-11" disabled={busy} onClick={() => run('DELETE', `/api/admin/invites/${encodeURIComponent(i.id)}`)}>
                  Revoke
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Users</h2>
        <UsersTable users={data.users} selfId={selfId} busy={busy} onAction={act} />
      </section>
      <InviteDialog open={inviting} onOpenChange={setInviting} onCreated={() => void load()} />
    </div>
  );
}
