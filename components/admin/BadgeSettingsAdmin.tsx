'use client';

import { useEffect, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { BTN, FIELD_LABEL, HINT, INPUT } from './adminStyles';
import { errorOf } from './ExamsAdmin';

// Spec (Certificate and Open Badge, Funnel): exposes only the badge paths; shown verbatim (preflight S18).
export const FUNNEL_COMMAND = 'tailscale funnel --bg --set-path /badges http://127.0.0.1:3000/badges';

interface BadgeSettings {
  publicBaseUrl: string | null;
  effectiveBaseUrl: string;
  key: { kid: string; fingerprint: string } | null;
  previousKeys: number;
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };

// Spec (Admin): the public base URL, the issuer key (fingerprint, Rotate key with confirmation) and the Funnel.
export function BadgeSettingsAdmin() {
  const [settings, setSettings] = useState<BadgeSettings | null>(null);
  const [failed, setFailed] = useState(false);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const apply = (next: BadgeSettings) => {
    setSettings(next);
    setUrl(next.publicBaseUrl ?? '');
  };

  useEffect(() => {
    let cancelled = false;
    fetch('/api/admin/badges')
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as BadgeSettings;
        if (!cancelled) apply(data);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function send(method: 'PUT' | 'POST', body: unknown, done: string) {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch('/api/admin/badges', { method, headers: JSON_HEADERS, body: JSON.stringify(body) });
      if (!res.ok) return setError(await errorOf(res));
      apply((await res.json()) as BadgeSettings);
      setConfirming(false);
      setMessage(done);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="min-w-0 gap-3">
      <CardHeader>
        <h2 className="text-lg leading-tight">Badge settings</h2>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {failed && <p className="text-destructive">Could not load the badge settings</p>}
        {!failed && settings === null && <p className="text-text-muted">Loading...</p>}
        {settings && (
          <>
            <form
              className="flex flex-col gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void send('PUT', { publicBaseUrl: url }, 'Saved.');
              }}
            >
              <label className={`${FIELD_LABEL} sm:max-w-xl`}>
                Public base URL
                <Input className={INPUT} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://<machine>.<tailnet>.ts.net" autoComplete="off" />
              </label>
              <p className={`${HINT} max-w-prose`}>The Funnel URL. Certificates, QR codes and badges link to its /badges pages.</p>
              {settings.publicBaseUrl === null && (
                <p className="max-w-prose font-medium text-destructive">
                  Not set: certificates show {settings.effectiveBaseUrl}, which only this machine can open.
                </p>
              )}
              <div>
                <Button type="submit" className={BTN} disabled={busy}>
                  Save URL
                </Button>
              </div>
            </form>

            <section className="flex flex-col gap-2">
              <h3 className="font-semibold">Issuer key</h3>
              {settings.key ? (
                <>
                  <p>
                    {settings.key.kid}, SHA-256 fingerprint: <code className="break-all">{settings.key.fingerprint}</code>
                  </p>
                  {settings.previousKeys > 0 && <p className={HINT}>{settings.previousKeys} earlier key(s) still verify older certificates.</p>}
                  {confirming ? (
                    <div className="flex flex-col gap-2">
                      <p className="max-w-prose">Rotate the issuer key? New certificates are signed with a new key; existing certificates keep verifying.</p>
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" variant="destructive" className={BTN} disabled={busy} onClick={() => send('POST', { rotate: true }, 'Key rotated.')}>
                          Confirm rotate
                        </Button>
                        <Button type="button" variant="outline" className={BTN} onClick={() => setConfirming(false)}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <Button type="button" variant="outline" className={BTN} disabled={busy} onClick={() => setConfirming(true)}>
                        Rotate key
                      </Button>
                    </div>
                  )}
                </>
              ) : (
                <p className={HINT}>No key yet. It is created when the first certificate is issued.</p>
              )}
            </section>

            <section className="flex flex-col gap-2">
              <h3 className="font-semibold">Tailscale Funnel</h3>
              <p className={`${HINT} max-w-prose`}>Run this on the server to expose only the badge pages to the internet:</p>
              <pre className="overflow-x-auto rounded-md border bg-surface-raised p-3 text-sm">
                <code>{FUNNEL_COMMAND}</code>
              </pre>
            </section>
            {message && <p role="status">{message}</p>}
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
