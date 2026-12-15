import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderWithIntl } from '@/test/renderWithIntl';

const replace = vi.fn();
const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace, refresh, push: vi.fn() }) }));

const signInEmail = vi.fn();
const getSession = vi.fn();
vi.mock('@/lib/auth/authClient', () => ({
  authClient: { signIn: { email: (...args: unknown[]) => signInEmail(...args) }, getSession: () => getSession() },
}));

import { LoginForm } from './LoginForm';
import { SetupForm } from './SetupForm';
import { SessionRefresher } from './SessionRefresher';
import { safeNext } from '@/lib/auth/nextPath';

beforeEach(() => {
  replace.mockReset();
  refresh.mockReset();
  signInEmail.mockReset();
  vi.stubGlobal('fetch', vi.fn());
});

function fill(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

describe('LoginForm', () => {
  it('says the account is disabled (ACCOUNT_DISABLED), and links to sign-up only while it is open', async () => {
    signInEmail.mockResolvedValue({ data: null, error: { status: 403, code: 'ACCOUNT_DISABLED' } });
    const { unmount } = renderWithIntl(<LoginForm signupOpen />);
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/signup');
    fill(/^email/i, 'sam@example.com');
    fill(/^password/i, 'a long password');
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This account is disabled.');
    expect(replace).not.toHaveBeenCalled();
    unmount();
    renderWithIntl(<LoginForm />);
    expect(screen.queryByRole('link', { name: 'Create an account' })).toBeNull();
  });

  it('signs in with email and password and goes to the next page', async () => {
    signInEmail.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    renderWithIntl(<LoginForm next="/lesson/x" />);
    fill(/^email/i, 'ada@example.com');
    fill(/^password/i, 'a long password');
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/lesson/x'));
    expect(signInEmail).toHaveBeenCalledWith({ email: 'ada@example.com', password: 'a long password' });
  });

  it('shows an error for a wrong password and stays on the page', async () => {
    signInEmail.mockResolvedValue({ data: null, error: { status: 401, code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid email or password' } });
    renderWithIntl(<LoginForm />);
    fill(/^email/i, 'ada@example.com');
    fill(/^password/i, 'wrong password');
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Wrong email or password.'));
    expect(replace).not.toHaveBeenCalled();
  });

  it('is translated into German', () => {
    renderWithIntl(<LoginForm />, 'de');
    expect(screen.getByRole('button', { name: 'Anmelden' })).toBeInTheDocument();
  });
});

describe('safeNext', () => {
  it('keeps same-site paths and drops everything else', () => {
    expect(safeNext('/lesson/x?a=1')).toBe('/lesson/x?a=1');
    for (const bad of [undefined, '', 'https://evil.example', '//evil.example', '/\\evil.example', 'lesson', '/login', '/setup'])
      expect(safeNext(bad)).toBe('/');
  });
});

describe('SetupForm', () => {
  function fillAll(password: string, confirm: string, setupCode = 'abcd-efgh-jkmn-pqrs') {
    if (setupCode) fill(/^setup code/i, setupCode);
    fill(/^name/i, 'Olga');
    fill(/^email/i, 'olga@example.com');
    fill(/^password$/i, password);
    fill(/^confirm password/i, confirm);
    fireEvent.click(screen.getByRole('button', { name: /create owner account/i }));
  }

  it('refuses a password shorter than 10 characters without calling the server', async () => {
    renderWithIntl(<SetupForm />);
    fillAll('short', 'short');
    expect(await screen.findByRole('alert')).toHaveTextContent('at least 10 characters');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('refuses a confirmation that does not match', async () => {
    renderWithIntl(<SetupForm />);
    fillAll('a long password', 'a long passwork');
    expect(await screen.findByRole('alert')).toHaveTextContent('do not match');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('posts the Owner details and goes home', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    renderWithIntl(<SetupForm />);
    fillAll('a long password', 'a long password');
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe('/api/setup');
    expect(JSON.parse(String(init?.body))).toEqual({ setupCode: 'abcd-efgh-jkmn-pqrs', name: 'Olga', email: 'olga@example.com', password: 'a long password' });
  });

  it('says so when setup is already done', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ error: 'setup_done' }), { status: 409 }));
    renderWithIntl(<SetupForm />);
    fillAll('a long password', 'a long password');
    expect(await screen.findByRole('alert')).toHaveTextContent('Setup is already done');
  });

  it('asks for the setup code before calling the server', async () => {
    renderWithIntl(<SetupForm />);
    fillAll('a long password', 'a long password', '');
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter the setup code');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('says so when the setup code is wrong, or after too many wrong codes', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ error: 'setup_code' }), { status: 403 }));
    renderWithIntl(<SetupForm />);
    fillAll('a long password', 'a long password');
    expect(await screen.findByRole('alert')).toHaveTextContent('setup code is not right');
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ error: 'too_many_attempts' }), { status: 429 }));
    fireEvent.click(screen.getByRole('button', { name: /create owner account/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many wrong setup codes');
  });
});

describe('SessionRefresher', () => {
  it('asks get-session on mount and every hour, so the refreshed cookie reaches the browser', () => {
    vi.useFakeTimers();
    try {
      getSession.mockReset().mockResolvedValue({ data: null, error: null });
      const { unmount } = renderWithIntl(<SessionRefresher />);
      expect(getSession).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(60 * 60 * 1000);
      expect(getSession).toHaveBeenCalledTimes(2);
      unmount();
      vi.advanceTimersByTime(60 * 60 * 1000);
      expect(getSession).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
