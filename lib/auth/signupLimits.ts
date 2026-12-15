// Limits on open sign-up and verification mail (Task 3 review I1). /api/signup calls Better Auth through auth.api,
// which skips its HTTP rate limiter, so the app limits here. A limit hit gets the same generic answer as a normal
// open sign-up ("check your email"), so it never tells whether an address has an account.
//  - a global cap on open sign-ups per rolling hour (needs no client IP): SIGNUP_MAX_PER_HOUR, default 30;
//  - a per-address cooldown on repeated sign-ups and on verification mails to the same address;
//  - a per-IP cap on open sign-ups (Task 11), keyed on the trusted client IP (lib/auth/clientIp.ts).
// Kept in memory, process-wide (one Node process serves the app; a restart starts the counts afresh).

export const DEFAULT_SIGNUPS_PER_HOUR = 30;
export const ADDRESS_COOLDOWN_MS = 2 * 60_000;
const HOUR_MS = 60 * 60_000;

const fromEnv = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};
export const signupsPerHour = (): number => fromEnv('SIGNUP_MAX_PER_HOUR', DEFAULT_SIGNUPS_PER_HOUR);

// Re-review N1: every verification mail (sign-up, invite, Resend) also counts against one global rolling-hour cap,
// so Resend can't be used to flood mail to a pile of pending addresses. VERIFICATION_MAX_PER_HOUR, default 60.
export const DEFAULT_VERIFICATION_MAILS_PER_HOUR = 60;
export const verificationMailsPerHour = (): number => fromEnv('VERIFICATION_MAX_PER_HOUR', DEFAULT_VERIFICATION_MAILS_PER_HOUR);

type State = { signups: number[]; mails: number[]; byIp: Map<string, number[]>; last: Map<string, number>; now: () => number };
const KEY = Symbol.for('nadoch.signupLimits');
function state(): State {
  const g = globalThis as typeof globalThis & { [KEY]?: State };
  return (g[KEY] ??= { signups: [], mails: [], byIp: new Map(), last: new Map(), now: () => Date.now() });
}

// Tests only: clear the counts, and optionally drive the clock.
export function resetSignupLimits(now?: () => number): void {
  const s = state();
  s.signups = [];
  s.mails = [];
  s.byIp.clear();
  s.last.clear();
  s.now = now ?? (() => Date.now());
}

// Task 11: open sign-ups per client IP per rolling hour, SIGNUP_MAX_PER_IP_PER_HOUR, default 5. The IP is the
// rightmost X-Forwarded-For entry, the one Tailscale Serve writes (lib/auth/clientIp.ts); with no trusted IP only
// the global cap applies.
export { clientIp } from './clientIp';
export const DEFAULT_SIGNUPS_PER_IP_PER_HOUR = 5;
export const signupsPerIpPerHour = (): number => fromEnv('SIGNUP_MAX_PER_IP_PER_HOUR', DEFAULT_SIGNUPS_PER_IP_PER_HOUR);

function coolingDown(key: string): boolean {
  const s = state();
  const at = s.last.get(key);
  return at !== undefined && s.now() - at < ADDRESS_COOLDOWN_MS;
}

function mark(key: string): void {
  const s = state();
  if (s.last.size > 10_000) for (const [k, at] of s.last) if (s.now() - at >= ADDRESS_COOLDOWN_MS) s.last.delete(k);
  s.last.set(key, s.now());
}

// An open sign-up may go ahead: false means answer generically and do nothing. Records the attempt when allowed.
export function takeOpenSignup(email: string, ip: string | null): boolean {
  const s = state();
  const now = s.now();
  s.signups = s.signups.filter((t) => now - t < HOUR_MS);
  if (coolingDown(`signup:${email}`)) return false;
  const fromIp = ip === null ? null : (s.byIp.get(ip) ?? []).filter((t) => now - t < HOUR_MS);
  if (fromIp && fromIp.length >= signupsPerIpPerHour()) return false;
  if (s.signups.length >= signupsPerHour()) return false;
  s.signups.push(now);
  mark(`signup:${email}`);
  if (ip !== null && fromIp) {
    if (s.byIp.size > 10_000) s.byIp.clear();
    s.byIp.set(ip, [...fromIp, now]);
  }
  return true;
}

// One verification mail per address per cooldown, whatever asked for it (sign-up, Resend, a replaced account),
// and at most verificationMailsPerHour() in all. `bypassCooldown` is for an invite sign-up (one Owner-issued token),
// so a recent squatter's mail can't swallow the invitee's link; the global cap still applies. Silent: the caller
// gives its usual answer either way.
export function takeVerificationMail(email: string, { bypassCooldown = false } = {}): boolean {
  const s = state();
  const now = s.now();
  const key = `mail:${email.trim().toLowerCase()}`;
  if (!bypassCooldown && coolingDown(key)) return false;
  s.mails = s.mails.filter((t) => now - t < HOUR_MS);
  if (s.mails.length >= verificationMailsPerHour()) return false;
  s.mails.push(now);
  mark(key);
  return true;
}
