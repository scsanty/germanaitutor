import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderWithIntl } from '@/test/renderWithIntl';

// Plan 8 Task 2 on the login page: passkeys (WebAuthn mocked through the auth client), magic link, Google, and
// the unverified-email message with Resend.
const replace = vi.fn();
const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace, refresh, push: vi.fn() }) }));

const client = {
  email: vi.fn(),
  passkey: vi.fn(),
  magicLink: vi.fn(),
  social: vi.fn(),
  sendVerificationEmail: vi.fn(),
};
vi.mock('@/lib/auth/authClient', () => ({
  authClient: {
    signIn: {
      email: (...a: unknown[]) => client.email(...a),
      passkey: (...a: unknown[]) => client.passkey(...a),
      magicLink: (...a: unknown[]) => client.magicLink(...a),
      social: (...a: unknown[]) => client.social(...a),
    },
    sendVerificationEmail: (...a: unknown[]) => client.sendVerificationEmail(...a),
  },
}));

import { LoginForm } from './LoginForm';

const NONE = { google: false, magicLink: false, passkey: true };
const ALL = { google: true, magicLink: true, passkey: true };

beforeEach(() => {
  replace.mockReset();
  refresh.mockReset();
  Object.values(client).forEach((f) => f.mockReset());
});

const fill = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('LoginForm sign-in methods', () => {
  it('hides Google and the email link when they are not set up, and shows the passkey button', () => {
    renderWithIntl(<LoginForm providers={NONE} />);
    expect(screen.queryByRole('button', { name: /google/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /email me a link/i })).toBeNull();
    expect(screen.getByRole('button', { name: 'Sign in with a passkey' })).toBeInTheDocument();
  });

  it('signs in with a passkey and goes on', async () => {
    client.passkey.mockResolvedValue({ data: { session: {} }, error: null });
    renderWithIntl(<LoginForm providers={NONE} next="/lesson/x" />);
    click(/sign in with a passkey/i);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/lesson/x'));
    expect(client.passkey).toHaveBeenCalledTimes(1);
  });

  it('shows an alert when the passkey is refused or WebAuthn throws', async () => {
    client.passkey.mockResolvedValueOnce({ data: null, error: { code: 'AUTH_CANCELLED', status: 400 } });
    renderWithIntl(<LoginForm providers={NONE} />);
    click(/sign in with a passkey/i);
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/passkey sign-in did not work/i));
    client.passkey.mockRejectedValueOnce(new Error('NotAllowedError'));
    click(/sign in with a passkey/i);
    await waitFor(() => expect(client.passkey).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('alert')).toHaveTextContent(/passkey sign-in did not work/i);
    expect(replace).not.toHaveBeenCalled();
  });

  it('emails a sign-in link to the address typed, coming back to the next page', async () => {
    client.magicLink.mockResolvedValue({ data: { status: true }, error: null });
    renderWithIntl(<LoginForm providers={ALL} next="/lesson/x" />);
    click(/email me a link/i);
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter your email address first.');
    expect(client.magicLink).not.toHaveBeenCalled();
    fill(/^email/i, ' ada@example.com ');
    click(/email me a link/i);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/ada@example.com/));
    expect(client.magicLink).toHaveBeenCalledWith({ email: 'ada@example.com', callbackURL: '/lesson/x', errorCallbackURL: '/login?failed=magic-link' });
  });

  it('starts Google sign-in only when Google is set up', async () => {
    client.social.mockResolvedValue({ data: { url: 'https://accounts.google.com/x' }, error: null });
    renderWithIntl(<LoginForm providers={ALL} />);
    click(/sign in with google/i);
    await waitFor(() => expect(client.social).toHaveBeenCalledWith({ provider: 'google', callbackURL: '/', errorCallbackURL: '/login?failed=google' }));
  });

  it('explains a failed Google or link sign-in that came back to the page', () => {
    renderWithIntl(<LoginForm providers={ALL} failed="google" />);
    expect(screen.getByRole('alert')).toHaveTextContent(/only works for an account that already uses this Google address/i);
  });

  it('an unverified user sees "Verify your email" with Resend, which mails a new link', async () => {
    client.email.mockResolvedValue({ data: null, error: { status: 403, code: 'EMAIL_NOT_VERIFIED' } });
    client.sendVerificationEmail.mockResolvedValue({ data: { status: true }, error: null });
    renderWithIntl(<LoginForm providers={ALL} />);
    fill(/^email/i, 'ada@example.com');
    fill(/^password/i, 'a long password');
    click(/^sign in$/i);
    expect(await screen.findByText('Verify your email')).toBeInTheDocument();
    click(/^resend$/i);
    await waitFor(() => expect(client.sendVerificationEmail).toHaveBeenCalledWith({ email: 'ada@example.com', callbackURL: '/verify-email?verified=1' }));
    expect(await screen.findByText('A new link is on its way.')).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it('without email set up, an unverified user is told to ask the Owner instead of Resend', async () => {
    client.email.mockResolvedValue({ data: null, error: { status: 403, code: 'EMAIL_NOT_VERIFIED' } });
    renderWithIntl(<LoginForm providers={NONE} />, 'de');
    fill(/^e-mail/i, 'ada@example.com');
    fill(/^passwort/i, 'a long password');
    fireEvent.click(screen.getByRole('button', { name: 'Anmelden' }));
    expect(await screen.findByText('Bestätige deine E-Mail-Adresse')).toBeInTheDocument();
    expect(screen.getByText(/Bitte den Owner/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Erneut senden' })).toBeNull();
  });
});
