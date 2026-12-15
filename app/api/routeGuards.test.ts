// @vitest-environment node
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Role } from '@/lib/auth/roles';

// Task 5: every route file is either public (on the list below, matching the proxy's public paths) or answers a
// signed-out request with 401 before it touches the database, and every admin route answers 403 to a user without its
// role (preflight S8, B5). A new route file fails here until it is guarded or listed. Task 8's isolation test builds on
// the same walk.
vi.mock('@/lib/auth/session', async () => (await import('@/test/session')).sessionModuleMock());
vi.mock('@/lib/db/client', async () => {
  const actual = await vi.importActual<typeof import('@/lib/db/client')>('@/lib/db/client');
  return {
    ...actual,
    getDb: () => {
      throw new Error('a route touched the database before its guard');
    },
  };
});

import { mockSignedIn, mockSignedOut } from '@/test/session';

const ROOT = join(__dirname, '..', '..');
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;

// Public on purpose (proxy.ts PUBLIC_PATHS, the /api/auth/ catch-all and the badge paths).
const PUBLIC = new Set([
  'app/api/auth/[...all]/route.ts',
  'app/api/auth-providers/route.ts',
  'app/api/setup/route.ts',
  'app/api/signup/route.ts',
  'app/api/signup/finish/route.ts',
]);
const isPublic = (file: string) => PUBLIC.has(file) || file.startsWith('app/badges/');

const OWNER = [
  'app/api/admin/settings/',
  'app/api/admin/badges/',
  'app/api/admin/exams/certificates/',
  'app/api/admin/users/',
  'app/api/admin/invites/',
  'app/api/admin/legal/',
  'app/api/backup/',
  'app/api/reset/',
];
const EITHER_ADMIN = ['app/api/admin/notifications/'];

// The role each route needs; null: any signed-in user.
function requiredRoles(file: string): readonly Role[] | null {
  if (OWNER.some((p) => file.startsWith(p))) return ['owner'];
  if (EITHER_ADMIN.some((p) => file.startsWith(p))) return ['owner', 'content_admin'];
  if (file.startsWith('app/api/admin/')) return ['content_admin'];
  return null;
}

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return routeFiles(path);
    return name === 'route.ts' ? [relative(ROOT, path)] : [];
  });
}

const FILES = routeFiles(join(ROOT, 'app')).sort();
const PARAMS = { id: '1', otherId: '2', hash: 'a'.repeat(64), track: 'generic', level: 'A1', mode: 'conversation', rest: ['x'] };
type Handler = (request: Request, context: { params: Promise<typeof PARAMS> }) => Promise<Response> | Response;

async function call(handler: Handler, method: string): Promise<Response> {
  const body = method === 'GET' || method === 'DELETE' ? undefined : '{}';
  const request = new Request('http://localhost/api/x', { method, body, headers: { 'content-type': 'application/json' } });
  return handler(request, { params: Promise.resolve(PARAMS) });
}

describe('route guards over every route file', () => {
  let modules: Record<string, Partial<Record<(typeof METHODS)[number], Handler>>>;
  beforeAll(async () => {
    modules = {};
    for (const file of FILES) modules[file] = await import(`@/${file.replace(/\.ts$/, '')}`);
  }, 60_000);

  it('finds the route files', () => {
    expect(FILES.length).toBeGreaterThan(100);
    expect(FILES).toContain('app/api/backup/export/route.ts');
  });

  it('lists only public files that exist', () => {
    for (const file of PUBLIC) expect(FILES).toContain(file);
  });

  it('every non-public handler answers 401 when signed out, without touching the database', async () => {
    mockSignedOut();
    for (const file of FILES.filter((f) => !isPublic(f))) {
      const handlers = METHODS.filter((m) => typeof modules[file][m] === 'function');
      expect(handlers.length, file).toBeGreaterThan(0);
      for (const method of handlers) {
        const res = await call(modules[file][method]!, method);
        expect(res.status, `${method} ${file}`).toBe(401);
      }
    }
  });

  it('every role-guarded handler answers 403 to a signed-in user without the role', async () => {
    const guarded = FILES.filter((f) => !isPublic(f) && requiredRoles(f));
    expect(guarded.length).toBeGreaterThan(30);
    for (const file of guarded) {
      const needed = requiredRoles(file)!;
      // Every role except the ones that pass: a student, plus the other admin role when only one is needed.
      const without = (['owner', 'content_admin'] as Role[]).filter((r) => !needed.includes(r));
      for (const method of METHODS.filter((m) => typeof modules[file][m] === 'function')) {
        mockSignedIn({ id: 'student', roles: ['student'] });
        expect((await call(modules[file][method]!, method)).status, `${method} ${file} as a student`).toBe(403);
        if (without.length > 0) {
          mockSignedIn({ id: 'other-admin', roles: [...without, 'student'] });
          expect((await call(modules[file][method]!, method)).status, `${method} ${file} as ${without.join('+')}`).toBe(403);
        }
      }
    }
  });

  it('no route keeps the old admin password check', () => {
    for (const file of FILES) expect(readFileSync(join(ROOT, file), 'utf8'), file).not.toMatch(/isAdminSessionValid|notAdmin\(/);
  });
});
