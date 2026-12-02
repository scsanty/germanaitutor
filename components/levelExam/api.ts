'use client';

import type { SittingView } from '@/lib/services/examSittingService';

export type ApiOutcome<T> = { ok: true; data: T } | { ok: false; status: number; body: unknown };

// One JSON call to the level exam API. A network failure is status 0, so callers can tell it from a refusal.
export async function callApi<T>(url: string, init?: { method?: string; body?: unknown }): Promise<ApiOutcome<T>> {
  try {
    const res = await fetch(url, {
      method: init?.method ?? 'GET',
      ...(init?.body !== undefined ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(init.body) } : {}),
    });
    const data = await res.json().catch(() => ({}));
    return res.ok ? { ok: true, data: data as T } : { ok: false, status: res.status, body: data };
  } catch {
    return { ok: false, status: 0, body: {} };
  }
}

export const sittingUrl = (id: number, path = '') => `/api/level-exam/sittings/${id}${path}`;

// Server clock minus client clock, from the sitting's serverNow: the client timer only displays the server deadline.
export const offsetOf = (sitting: SittingView) => Date.parse(sitting.serverNow) - Date.now();

// The sitting's own countdown length, from its start to its deadline (the server's, which is authoritative).
export const minutesToDeadline = (sitting: SittingView) =>
  sitting.deadlineAt ? (Date.parse(sitting.deadlineAt) - Date.parse(sitting.startedAt)) / 60_000 : 0;

export const isGraded = (sitting: SittingView) => sitting.status === 'passed' || sitting.status === 'failed';

// The API error code, if any (`exam_deadline_passed` means the server already handed the sitting in).
export const codeOf = (body: unknown): string | null =>
  body && typeof body === 'object' && typeof (body as { code?: unknown }).code === 'string' ? (body as { code: string }).code : null;
