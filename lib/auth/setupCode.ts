import type Database from 'better-sqlite3';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { dataDir, getDb } from '@/lib/db/client';
import { isSetupDone } from './setup';

// Final review I1: while no user exists, /setup would make whoever submits first the Owner (and give them the
// data and the stored AI keys). After a reset or a zero-user restore other tailnet members are already around, so
// /api/setup requires a one-time setup code that only someone with the server log or the data volume can read.
//  - Generated when no user exists (server start, the /setup page, a reset, a zero-user import), written to
//    <data dir>/setup-code with mode 0600 and printed once to the server log.
//  - A reset or an import regenerates it, so an older code never works again.
//  - Consumed (the file deleted) when setup succeeds.
//  - Compared in constant time; wrong attempts are rate-limited (in memory, per client IP and in all).

const ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789'; // no I, L, O, U, 0 or 1: easy to read out of a log
const CODE_LENGTH = 16; // ≈ 78 bits

export const setupCodePath = (): string => join(dataDir(), 'setup-code');

function newCode(): string {
  const bytes = randomBytes(CODE_LENGTH * 2);
  let code = '';
  // Rejection sampling keeps every character equally likely (256 isn't a multiple of 30).
  for (const b of bytes) {
    if (b >= 240) continue;
    code += ALPHABET[b % ALPHABET.length];
    if (code.length === CODE_LENGTH) break;
  }
  return code.length === CODE_LENGTH ? code : newCode();
}

// Display form: four groups of four. Input may use any case, spaces or hyphens.
export const formatSetupCode = (code: string): string => code.match(/.{1,4}/g)!.join('-');
const normalise = (code: string): string => code.toUpperCase().replace(/[\s-]/g, '');

function readCode(): string | null {
  try {
    const code = normalise(readFileSync(setupCodePath(), 'utf8'));
    return code.length === CODE_LENGTH ? code : null;
  } catch {
    return null;
  }
}

// The current code while no user exists (generating and logging it if there's none yet); null once setup is done.
export function ensureSetupCode(db: Database.Database = getDb()): string | null {
  if (isSetupDone(db)) return null;
  const existing = readCode();
  if (existing) return existing;
  const code = newCode();
  mkdirSync(dataDir(), { recursive: true });
  writeFileSync(setupCodePath(), `${formatSetupCode(code)}\n`, { mode: 0o600 });
  chmodSync(setupCodePath(), 0o600);
  console.log(`[setup] No account exists yet. Setup code: ${formatSetupCode(code)} (also in ${setupCodePath()}). Enter it on /setup to create the Owner.`);
  return code;
}

// A reset or an import replaced the database: drop the old code, and make a new one if the new database has no user.
export function regenerateSetupCode(db: Database.Database = getDb()): string | null {
  removeSetupCode();
  return ensureSetupCode(db);
}

export function removeSetupCode(): void {
  if (existsSync(setupCodePath())) rmSync(setupCodePath(), { force: true });
}

// ---- wrong-attempt limit ----
export const WRONG_PER_IP = 5;
export const WRONG_IN_ALL = 30;
export const WRONG_WINDOW_MS = 15 * 60_000;

type State = { all: number[]; byIp: Map<string, number[]>; now: () => number };
const KEY = Symbol.for('nadoch.setupCodeLimits');
function state(): State {
  const g = globalThis as typeof globalThis & { [KEY]?: State };
  return (g[KEY] ??= { all: [], byIp: new Map(), now: () => Date.now() });
}

// Tests only.
export function resetSetupCodeLimits(now?: () => number): void {
  const s = state();
  s.all = [];
  s.byIp.clear();
  s.now = now ?? (() => Date.now());
}

const recent = (times: number[], now: number) => times.filter((t) => now - t < WRONG_WINDOW_MS);
const digest = (s: string) => createHash('sha256').update(s).digest();

export type SetupCodeCheck = 'ok' | 'wrong' | 'limited';

// Checks a submitted code against the current one. Once a limit is reached even the right code is refused until
// the window passes, so the limit can't be probed. A wrong attempt counts against the IP and the global cap.
export function checkSetupCode(given: unknown, ip: string | null, db: Database.Database = getDb()): SetupCodeCheck {
  const s = state();
  const now = s.now();
  s.all = recent(s.all, now);
  const fromIp = ip === null ? [] : recent(s.byIp.get(ip) ?? [], now);
  if (s.all.length >= WRONG_IN_ALL || fromIp.length >= WRONG_PER_IP) return 'limited';
  const expected = ensureSetupCode(db);
  const submitted = typeof given === 'string' ? normalise(given) : '';
  // Equal-length digests, so timingSafeEqual never throws and the time doesn't depend on where the codes differ.
  const match = expected !== null && timingSafeEqual(digest(submitted), digest(expected));
  if (match) return 'ok';
  s.all.push(now);
  if (ip !== null) {
    if (s.byIp.size > 10_000) s.byIp.clear();
    s.byIp.set(ip, [...fromIp, now]);
  }
  return 'wrong';
}
