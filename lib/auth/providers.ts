import type Database from 'better-sqlite3';
import { isEmailSetUp } from '@/lib/services/mailService';

// Google is on only when both env values are set (N2); the login page hides the button otherwise.
export function googleCredentials(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export type AuthProviders = { google: boolean; magicLink: boolean; passkey: boolean };

// The sign-in methods the login page offers. Magic links need the Owner's SMTP settings (N1).
export function authProviders(db: Database.Database): AuthProviders {
  return { google: googleCredentials() !== null, magicLink: isEmailSetUp(db), passkey: true };
}
