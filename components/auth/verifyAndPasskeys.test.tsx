import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderWithIntl } from '@/test/renderWithIntl';

// /verify-email states and Resend, and Profile's passkey list (WebAuthn mocked through the auth client).
const client = { sendVerificationEmail: vi.fn(), list: vi.fn(), add: vi.fn(), remove: vi.fn() };
vi.mock('@/lib/auth/authClient', () => ({
  authClient: {
    sendVerificationEmail: (...a: unknown[]) => client.sendVerificationEmail(...a),
    passkey: {
      listUserPasskeys: (...a: unknown[]) => client.list(...a),
      addPasskey: (...a: unknown[]) => client.add(...a),
      deletePasskey: (...a: unknown[]) => client.remove(...a),
    },
  },
}));

import { VerifyEmail } from './VerifyEmail';
import { PasskeyCard } from './PasskeyCard';

beforeEach(() => Object.values(client).forEach((f) => f.mockReset()));

const click = (name: RegExp | string) => fireEvent.click(screen.getByRole('button', { name }));

describe('VerifyEmail', () => {
  it('pending: asks to open the link and resends to the typed address', async () => {
    client.sendVerificationEmail.mockResolvedValue({ data: { status: true }, error: null });
    renderWithIntl(<VerifyEmail state="pending" emailEnabled />);
    expect(screen.getByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^email/i), { target: { value: 'ada@example.com' } });
    click('Resend');
    await waitFor(() => expect(client.sendVerificationEmail).toHaveBeenCalledWith({ email: 'ada@example.com', callbackURL: '/verify-email?verified=1' }));
    expect(await screen.findByRole('status')).toHaveTextContent(/new link is on its way/i);
  });

  it('invalid: says the link expired and offers Resend; a failed send is an alert', async () => {
    client.sendVerificationEmail.mockResolvedValue({ data: null, error: { status: 500 } });
    renderWithIntl(<VerifyEmail state="invalid" emailEnabled />);
    expect(screen.getByText(/expired or is not valid/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^email/i), { target: { value: 'ada@example.com' } });
    click('Resend');
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be sent/i);
  });

  it('done: confirms and links on; without email set up there is no Resend', () => {
    const { unmount } = renderWithIntl(<VerifyEmail state="done" emailEnabled />);
    expect(screen.getByRole('heading', { name: 'Email verified' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continue' })).toHaveAttribute('href', '/');
    unmount();
    renderWithIntl(<VerifyEmail state="pending" emailEnabled={false} />, 'de');
    expect(screen.getByText(/Bitte den Owner/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Erneut senden' })).toBeNull();
  });
});

const KEY = { id: 'pk1', name: 'Laptop', createdAt: '2026-12-01T10:00:00.000Z' };

describe('PasskeyCard', () => {
  it('lists passkeys, adds one, and removes one', async () => {
    client.list.mockResolvedValueOnce({ data: [], error: null });
    renderWithIntl(<PasskeyCard />);
    expect(await screen.findByText('No passkeys yet.')).toBeInTheDocument();

    client.add.mockResolvedValue({ data: { id: 'pk1' }, error: null });
    client.list.mockResolvedValueOnce({ data: [KEY], error: null });
    click('Add a passkey');
    expect(await screen.findByText('Laptop')).toBeInTheDocument();
    expect(screen.getByText('Added 2026-12-01')).toBeInTheDocument();

    client.remove.mockResolvedValue({ data: { status: true }, error: null });
    client.list.mockResolvedValueOnce({ data: [], error: null });
    click('Remove passkey Laptop');
    await waitFor(() => expect(client.remove).toHaveBeenCalledWith({ id: 'pk1' }));
    expect(await screen.findByText('No passkeys yet.')).toBeInTheDocument();
  });

  it('a refused or cancelled registration shows an alert; a stale session asks to sign in again', async () => {
    client.list.mockResolvedValue({ data: [], error: null });
    renderWithIntl(<PasskeyCard />);
    await screen.findByText('No passkeys yet.');
    client.add.mockResolvedValueOnce({ data: null, error: { code: 'ERROR_CEREMONY_ABORTED', status: 400 } });
    click('Add a passkey');
    expect(await screen.findByRole('alert')).toHaveTextContent('The passkey could not be added.');
    client.add.mockResolvedValueOnce({ data: null, error: { code: 'SESSION_NOT_FRESH', status: 403 } });
    click('Add a passkey');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/sign in again/i));
  });

  it('says so when the list cannot be loaded', async () => {
    client.list.mockResolvedValue({ data: null, error: { status: 500 } });
    renderWithIntl(<PasskeyCard />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Your passkeys could not be loaded.');
  });
});
