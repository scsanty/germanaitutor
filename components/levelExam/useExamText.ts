'use client';

import { useFormatter } from 'next-intl';
import { useApiErrorText } from '@/components/useApiErrorText';

// A date and time in the app's language, as the tree's exam node shows it.
export function useWhen(): (iso: string) => string {
  const format = useFormatter();
  return (iso) => format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });
}

// API error text for the exam: the `exam_cooldown` error carries a raw ISO `retryAt`, shown in the app's language.
export function useExamErrorText(): (data: unknown, fallback: string) => string {
  const errorText = useApiErrorText();
  const when = useWhen();
  return (data, fallback) => {
    const body = data && typeof data === 'object' ? (data as { params?: unknown }) : null;
    const params = body?.params && typeof body.params === 'object' ? (body.params as Record<string, unknown>) : null;
    if (params && typeof params.retryAt === 'string' && !Number.isNaN(Date.parse(params.retryAt))) {
      return errorText({ ...body, params: { ...params, retryAt: when(params.retryAt) } }, fallback);
    }
    return errorText(data, fallback);
  };
}

// The refusals that need the admin (spec: "The reason is shown with the admin contact hint").
export const ADMIN_CODES = new Set(['audio_unavailable', 'speech_unavailable', 'no_provider', 'exam_generation_failed']);
