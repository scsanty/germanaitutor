import { r, type Classified } from './caseTypes';
import { ACCOUNT_CASES } from './casesAccount';
import { EXAM_CASES } from './casesExam';

// Task 8: every route file of the app, classified. A file missing here fails the isolation test, so a new route has
// to be placed (per-user cases, shared content, admin or public) before the suite passes.
const OTHER: Record<string, Classified> = {
  // Shared content: no per-user table is read; every user gets the same answer.
  [r('audio/[hash]')]: { kind: 'shared', reason: 'listening audio cache, addressed by the content hash of a shared transcript' },
  [r('curriculum/tracks')]: { kind: 'shared', reason: 'the curriculum structure (shared content)', sample: { method: 'GET', call: {} } },
  [r('curriculum/tracks/[track]/[level]')]: {
    kind: 'shared',
    reason: 'milestones and lessons of a level (shared content)',
    sample: { method: 'GET', call: { params: { track: 'generic', level: 'A1' } } },
  },
  [r('curriculum/lessons/[id]')]: { kind: 'shared', reason: 'a lesson, its exercises and links (shared content)', sample: { method: 'GET', call: { params: { id: 'a1-greet' } } } },

  // Instance-wide, Owner only: they act on every user by design.
  [r('backup/export')]: { kind: 'admin', reason: 'Owner: the whole-instance backup' },
  [r('backup/import')]: { kind: 'admin', reason: 'Owner: restores a whole-instance backup' },
  [r('reset')]: { kind: 'admin', reason: 'Owner: resets the instance' },

  // Before sign-in, by design (proxy.ts public paths).
  [r('auth/[...all]')]: { kind: 'public', reason: 'Better Auth: sign-in, sessions, verification (its own per-session checks)' },
  [r('auth-providers')]: { kind: 'public', reason: 'which sign-in methods are configured' },
  [r('setup')]: { kind: 'public', reason: 'first Owner; refuses once any user exists' },
  [r('signup')]: { kind: 'public', reason: 'invite or open sign-up' },
  [r('signup/finish')]: { kind: 'public', reason: 'sets the password from an emailed link' },

  // Open Badges (B3): public by design, looked up by certificate UUID; they return only the id and the signed credential.
  'app/badges/route.ts': { kind: 'public', reason: 'Open Badges: /badges itself, always 404' },
  'app/badges/issuer/route.ts': { kind: 'public', reason: 'Open Badges: the issuer profile' },
  'app/badges/[...rest]/route.ts': { kind: 'public', reason: 'Open Badges: the catch-all (404 for anything unknown)' },
  'app/badges/credentials/[id]/route.ts': { kind: 'public', reason: 'Open Badges: a signed credential by certificate UUID' },
  'app/badges/achievements/[level]/route.ts': { kind: 'public', reason: 'Open Badges: the achievement of a level (shared)' },
  'app/badges/verify/[id]/route.ts': { kind: 'public', reason: 'Open Badges: verification by certificate UUID' },
};

// Admin routes, by prefix (the same roles as app/api/routeGuards.test.ts). Owner and content-admin views span users on
// purpose: the user list, invites, the certificate list (listAll), notifications (S11: one shared admin inbox).
const ADMIN_PREFIX = 'app/api/admin/';
const ADMIN_REASON = 'role-guarded admin route (content or instance-wide); a student gets 403';

export const ROUTE_TABLE: Record<string, Classified> = { ...ACCOUNT_CASES, ...EXAM_CASES, ...OTHER };

export function classify(file: string): Classified | undefined {
  if (ROUTE_TABLE[file]) return ROUTE_TABLE[file];
  if (file.startsWith(ADMIN_PREFIX)) return { kind: 'admin', reason: ADMIN_REASON };
  return undefined;
}
