'use client';

import { useState, type FormEvent } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { BTN, FIELD_LABEL, HINT, INPUT } from './adminStyles';

type Created = { url: string; emailed: boolean; emailError?: string };
const EXTRA_ROLES = [
  { id: 'content_admin', label: 'Content admin' },
  { id: 'owner', label: 'Owner' },
] as const;

// Admin-only, English. Creates an invite (POST /api/admin/invites) and shows its link once, with a copy button.
export function InviteDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (open: boolean) => void; onCreated: () => void }) {
  const [email, setEmail] = useState('');
  const [roles, setRoles] = useState<string[]>([]);
  const [days, setDays] = useState('7');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Created | null>(null);
  const [copied, setCopied] = useState(false);

  function close(next: boolean) {
    if (!next) {
      setEmail('');
      setRoles([]);
      setDays('7');
      setError(null);
      setCreated(null);
      setCopied(false);
    }
    onOpenChange(next);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() || undefined, roles, expiresInDays: Number(days) }),
      });
      const data = (await res.json().catch(() => ({}))) as Created & { message?: string };
      if (!res.ok) return setError(data.message ?? `Could not create the invite (${res.status})`);
      setCreated(data);
      onCreated();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.url);
      setCopied(true);
    } catch {
      setError('Could not copy. Select the link and copy it by hand.');
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite someone</DialogTitle>
          <DialogDescription>The link works once. Every new account is a Student; add roles if needed.</DialogDescription>
        </DialogHeader>
        {created ? (
          <div className="flex flex-col gap-3">
            <label className={FIELD_LABEL}>
              Invite link
              <Input readOnly value={created.url} className={INPUT} onFocus={(e) => e.target.select()} />
            </label>
            <p role="status" className={HINT}>
              {copied ? 'Copied.' : created.emailed ? 'The link was also emailed.' : 'Send this link yourself. It is shown only now.'}
            </p>
            {created.emailError && <p className={HINT}>The email could not be sent: {created.emailError}</p>}
            <Button type="button" className={BTN} onClick={copy}>Copy link</Button>
          </div>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
            <label className={FIELD_LABEL}>
              Email (optional)
              <Input type="email" className={INPUT} value={email} onChange={(e) => setEmail(e.target.value)} />
              <span className={`${HINT} font-normal`}>With an email, only that address can use the invite, and it is emailed when email is set up.</span>
            </label>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-medium">Roles besides Student</legend>
              {EXTRA_ROLES.map((r) => (
                <label key={r.id} className="flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="size-4"
                    checked={roles.includes(r.id)}
                    onChange={(e) => setRoles((all) => (e.target.checked ? [...all, r.id] : all.filter((x) => x !== r.id)))}
                  />
                  {r.label}
                </label>
              ))}
            </fieldset>
            <label className={FIELD_LABEL}>
              Expires after (days)
              <Input type="number" min={1} max={30} className={INPUT} value={days} onChange={(e) => setDays(e.target.value)} />
            </label>
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <Button type="submit" className={BTN} disabled={busy}>{busy ? 'Creating…' : 'Create invite'}</Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
