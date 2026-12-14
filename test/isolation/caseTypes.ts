import type { Method, RouteCall } from './callRoute';
import type { AnnaIds } from './seedAnna';

// Task 8: how each route file is classified. Every app/**/route.ts must be in the table (app/api/isolation.test.ts).
type Ids = AnnaIds;

export type UserCase = {
  method: Method;
  // A label, when a method has more than one case.
  label?: string;
  call: (ids: Ids) => RouteCall;
  // Runs just before Ben's call (e.g. queue the AI reply it needs).
  before?: () => void;
  // Receives Ben's answer (e.g. a clip id a later case sends).
  after?: (json: any) => void;
  // Runs after every case of a lower phase (default 1): Ben's own session must exist first, or a clip he recorded.
  phase?: 2 | 3;
} & (
  | {
      // A list, an aggregate or a view of the user's own state. Ben: 200 with none of Anna's markers, and (after the
      // whole pass) the same answer once Anna is deleted. Anna: 200 with `aSees` in it (the positive control).
      kind: 'read';
      aSees?: (keyof typeof import('./markers').MARKERS)[];
      // Not compared before/after Anna's deletion, with the reason (e.g. a random pick).
      noDiff?: string;
    }
  | {
      // Ben names one of Anna's ids. Ben: exactly `status` (404 unless said), the same status and code as for an id
      // that never existed (`unknown`), and Anna's rows unchanged. Anna, with the same call afterwards: `aStatus` ('skip'
      // only where another case proves the same id and her call would destroy it).
      kind: 'foreign';
      status?: number;
      unknown: (ids: Ids) => RouteCall;
      aStatus: number | 'skip';
      // Anna's answer must also contain this, when her status alone (e.g. 400) wouldn't show her id was found.
      aText?: string;
    }
  | {
      // Ben acts on his own state (shared content ids, his own session). Ben: one of `status`, none of Anna's markers,
      // Anna's rows unchanged.
      kind: 'own';
      status: number[];
      // A problem with Ben's answer (e.g. it is Anna's run), or null.
      bCheck?: (json: any, ids: Ids) => string | null;
    }
);

export type Classified =
  | { kind: 'user'; cases: UserCase[] }
  // Shared content: the same for every user, no per-user rows read. `sample` is called as Ben (no markers expected).
  | { kind: 'shared'; reason: string; sample?: { method: Method; call: RouteCall } }
  // Role-guarded: a student answers 403 on every handler (checked here with Ben's real session).
  | { kind: 'admin'; reason: string }
  | { kind: 'public'; reason: string };

export const r = (path: string) => `app/api/${path}/route.ts`;
export const id = (n: number | string) => ({ id: String(n) });
