import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';

// Task 8: calls the real route handlers by file, the way Next would (a Request plus a params promise).
export const ROOT = join(__dirname, '..', '..');
export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
export type Method = (typeof METHODS)[number];

export type RouteCall = {
  params?: Record<string, string>;
  query?: Record<string, string | number>;
  body?: unknown;
  // Sent as is (speech uploads), instead of a JSON body.
  raw?: { bytes: Uint8Array; type: string };
};

type Handler = (request: Request, context: { params: Promise<Record<string, string>> }) => Promise<Response> | Response;
type RouteModule = Partial<Record<Method, Handler>>;

// The same file-system walk as app/api/routeGuards.test.ts (Task 5): every app/**/route.ts.
export function routeFiles(dir = join(ROOT, 'app')): string[] {
  return readdirSync(dir)
    .flatMap((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return routeFiles(path);
      return name === 'route.ts' ? [relative(ROOT, path)] : [];
    })
    .sort();
}

const modules = new Map<string, RouteModule>();

export async function loadRoute(file: string): Promise<RouteModule> {
  if (!modules.has(file)) modules.set(file, await import(/* @vite-ignore */ `@/${file.replace(/\.ts$/, '')}`));
  return modules.get(file)!;
}

export function exportedMethods(mod: RouteModule): Method[] {
  return METHODS.filter((m) => typeof mod[m] === 'function');
}

export type CallResult = { status: number; text: string; json: unknown };

export async function callRoute(file: string, method: Method, call: RouteCall = {}): Promise<CallResult> {
  const handler = (await loadRoute(file))[method];
  if (!handler) throw new Error(`${file} exports no ${method}`);
  const url = new URL(`http://localhost:3000/${file.replace(/^app\//, '').replace(/\/route\.ts$/, '')}`);
  for (const [k, v] of Object.entries(call.query ?? {})) url.searchParams.set(k, String(v));
  let init: RequestInit = { method };
  if (call.raw) init = { method, body: call.raw.bytes as BodyInit, headers: { 'content-type': call.raw.type } };
  else if (call.body !== undefined) init = { method, body: JSON.stringify(call.body), headers: { 'content-type': 'application/json' } };
  const res = await handler(new Request(url, init), { params: Promise.resolve(call.params ?? {}) });
  const type = res.headers.get('content-type') ?? '';
  // Binary bodies (PDF, audio) are compared as latin1 text: a marker inside still shows. A zip (Task 9: the personal
  // export) is compressed, so its files are unpacked and joined, each under its name.
  const text =
    type.includes('json') || type.startsWith('text/')
      ? await res.text()
      : type === 'application/zip'
        ? Object.entries(unzipSync(new Uint8Array(await res.arrayBuffer()))).map(([name, bytes]) => `== ${name}\n${strFromU8(bytes)}`).join('\n')
        : Buffer.from(await res.arrayBuffer()).toString('latin1');
  let json: unknown = null;
  try {
    json = type.includes('json') ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, text, json };
}
