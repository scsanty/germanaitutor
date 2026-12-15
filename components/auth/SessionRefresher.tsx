'use client';

import { useEffect } from 'react';
import { authClient } from '@/lib/auth/authClient';

const HOUR = 60 * 60 * 1000;

// Keeps an active user's session cookie alive. Server rendering reads the session without refreshing it
// (lib/auth/session.ts), so the browser asks /api/auth/get-session on load and hourly: once the session is a day
// old, that route handler extends it and sends the new cookie, so active users stay signed in past 7 days.
export function SessionRefresher() {
  useEffect(() => {
    const refresh = () => void authClient.getSession().catch(() => undefined);
    refresh();
    const timer = setInterval(refresh, HOUR);
    return () => clearInterval(timer);
  }, []);
  return null;
}
