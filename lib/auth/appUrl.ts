export const isProduction = () => process.env.NODE_ENV === 'production';

// Production needs an https APP_URL: Better Auth marks cookies Secure only for an https base URL, and the URL is
// the trusted origin, the passkey relying party (its hostname) and the Google redirect. Development falls back to
// localhost.
// Trailing slashes are stripped, so links built as `${appUrl()}/api/…` and the trusted origin stay exact.
export function appUrl(): string {
  const url = process.env.APP_URL?.trim().replace(/\/+$/, '');
  if (isProduction()) {
    if (!url || !url.startsWith('https://')) throw new Error('APP_URL must be set to the https address of the app in production');
    return url;
  }
  return url || 'http://localhost:3000';
}
