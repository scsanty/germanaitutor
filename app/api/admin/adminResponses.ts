import { NextResponse } from 'next/server';

// Shared by the admin settings, notifications and audio routes. Admin errors are English text. Every admin route
// starts with adminGuard(role) from lib/auth/routeGuard (preflight S8): 401 signed out, 403 without the role.

export function adminError(error: string, status: number): NextResponse {
  return NextResponse.json({ error }, { status });
}

export async function readJsonObject(request: Request): Promise<Record<string, unknown> | null> {
  const body = await request.json().catch(() => null);
  return typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
}
