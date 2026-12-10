import { APIError } from 'better-auth/api';
import { getDb } from '@/lib/db/client';
import { createMailService, isEmailSetUp, EMAIL_NOT_SET_UP, type MailServiceDeps } from '@/lib/services/mailService';
import { appUrl } from './appUrl';
import { VERIFY_CALLBACK } from './verifyPath';
import en from '@/messages/en.json';
import de from '@/messages/de.json';

// Sign-in links and email verification go through the Owner's SMTP settings (Listening's mail service, N1), to
// the user's own address. The account's language isn't known before sign-in, so each mail is in English and
// German.

// Tests inject a fake SMTP transport here (N1). Process-wide, like the auth instance: every bundle copy of this
// module must see the same value.
const DEPS_KEY = Symbol.for('nadoch.authMailDeps');
const depsStore = () => {
  const g = globalThis as typeof globalThis & { [DEPS_KEY]?: { deps: MailServiceDeps | null } };
  return (g[DEPS_KEY] ??= { deps: null });
};

export function setAuthMailDeps(deps: MailServiceDeps | null): void {
  depsStore().deps = deps;
}

type Kind = 'magicLink' | 'verify' | 'invite';

function compose(kind: Kind, url: string): { subject: string; text: string } {
  const pick = (m: typeof en) => ({ subject: m.auth.email[`${kind}Subject`], body: m.auth.email[`${kind}Body`].replace('{url}', url) });
  const [e, d] = [pick(en), pick(de)];
  return { subject: `${e.subject} / ${d.subject}`, text: `${e.body}\n\n---\n\n${d.body}` };
}

export function assertEmailSetUp(): void {
  if (!isEmailSetUp(getDb())) throw new APIError('BAD_REQUEST', { code: 'EMAIL_NOT_SET_UP', message: EMAIL_NOT_SET_UP });
}

// Checks SMTP synchronously (one error for everyone while it's off), then sends in the background: the response
// never waits on the mail server, so neither its speed nor a failure tells which addresses have accounts
// (review I2/M1). A failure is logged without the link, which carries a token.
function sendInBackground(kind: Kind, to: string, url: string): void {
  assertEmailSetUp();
  const db = getDb();
  const { subject, text } = compose(kind, url);
  void createMailService(db, depsStore().deps ?? {})
    .sendTo(to, subject, text)
    .catch((err: unknown) => console.error(`[auth] could not send the ${kind} email`, err instanceof Error ? err.message : String(err)));
}

export async function sendSignInLinkEmail(to: string, url: string): Promise<void> {
  sendInBackground('magicLink', to, url);
}

// Better Auth's verify endpoint, built here so the callback is ours, not the requester's.
export function verificationUrl(token: string): string {
  return `${appUrl()}/api/auth/verify-email?token=${encodeURIComponent(token)}&callbackURL=${encodeURIComponent(VERIFY_CALLBACK)}`;
}

export async function sendVerificationLinkEmail(to: string, token: string): Promise<void> {
  sendInBackground('verify', to, verificationUrl(token));
}

// Invites (Task 3) are sent by the Owner, so the send is awaited: the Owner sees a failure and still has the link.
export async function sendInviteEmail(to: string, url: string): Promise<void> {
  assertEmailSetUp();
  const { subject, text } = compose('invite', url);
  await createMailService(getDb(), depsStore().deps ?? {}).sendTo(to, subject, text);
}
