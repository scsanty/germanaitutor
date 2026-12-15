import { afterEach, beforeEach, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { closeDb, getDb } from '@/lib/db/client';
import { getAuth } from '@/lib/auth/auth';
import { setAuthMailDeps } from '@/lib/auth/authEmail';
import { saveSmtpSettings } from '@/lib/services/mailService';
import { createInvite } from '@/lib/services/inviteService';
import type { Role } from '@/lib/auth/roles';
import { createTestUser } from './users';
import { resetSignupLimits } from '@/lib/auth/signupLimits';

// Shared by the sign-up, open sign-up and disabled-user tests (plan 8 Task 3): a temp data folder per test, a fake
// SMTP transport (N1), and helpers over the real Better Auth instance.
export const sendMail = vi.fn(async (_m: { to: string; subject: string; text: string }) => ({}));

export function useAuthHarness(prefix: string): void {
  let dir = '';
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), prefix));
    process.env.GAIT_DATA_DIR = dir;
    sendMail.mockClear();
    resetSignupLimits();
    setAuthMailDeps({ createTransport: (() => ({ sendMail })) as never });
  });
  afterEach(() => {
    setAuthMailDeps(null);
    closeDb();
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
  });
}

const SMTP = { host: 'smtp.example.org', port: 465, secure: true, user: '', password: '', from: 'nadoch@example.org', to: 'owner@example.org' };
export const turnOnEmail = () => saveSmtpSettings(getDb(), SMTP);
export const settle = () => new Promise((r) => setTimeout(r, 50));
export const cookiesOf = (setCookies: string[]) => setCookies.map((c) => c.split(';')[0]).join('; ');
export const count = (sql: string, ...args: unknown[]) => (getDb().prepare(sql).get(...args) as { n: number }).n;
export const userCount = () => count('SELECT COUNT(*) AS n FROM "user"');
export const rolesOf = (email: string) =>
  (getDb().prepare('SELECT role FROM user_roles r JOIN "user" u ON u.id = r.user_id WHERE u.email = ? ORDER BY role').all(email) as { role: string }[]).map((r) => r.role);
export const verifiedOf = (email: string) => (getDb().prepare('SELECT emailVerified AS v FROM "user" WHERE email = ?').get(email) as { v: number } | undefined)?.v;

export const makeOwner = () => createTestUser(getDb(), { roles: ['owner', 'content_admin', 'student'], email: 'owner@example.com', password: 'owner password 1' });

export async function inviteToken(createdBy: string, opts: { email?: string; roles?: Role[]; expiresInDays?: number } = {}): Promise<string> {
  const { url } = await createInvite(getDb(), { roles: [], ...opts, createdBy });
  sendMail.mockClear(); // the invite email itself isn't what the sign-up tests look at
  return new URL(url).searchParams.get('invite')!;
}

export async function sessionEmail(cookie: string): Promise<string | null> {
  const s = await getAuth().api.getSession({ headers: new Headers({ cookie }) });
  return s?.user.email ?? null;
}

export async function signInCookie(email: string, password: string): Promise<string> {
  const res = await getAuth().api.signInEmail({ body: { email, password }, asResponse: true });
  if (!res.ok) throw new Error(`sign-in failed: ${res.status}`);
  return cookiesOf(res.headers.getSetCookie());
}

export const directSignUp = (email: string) =>
  getAuth().handler(
    new Request('http://localhost:3000/api/auth/sign-up/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', origin: 'http://localhost:3000' },
      body: JSON.stringify({ email, password: 'a long password', name: 'Walk In' }),
    }),
  );
