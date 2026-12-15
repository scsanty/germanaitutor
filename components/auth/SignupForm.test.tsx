import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderWithIntl } from '@/test/renderWithIntl';

const replace = vi.fn();
const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace, refresh, push: vi.fn() }) }));

import { SignupForm } from './SignupForm';

const fetchMock = vi.fn();
beforeEach(() => {
  replace.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

const answer = (status: number, body: unknown) => fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
const fill = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
function fillAll(withPassword = true) {
  fill(/^name/i, 'Ben');
  fill(/^email/i, 'ben@example.com');
  if (!withPassword) return;
  fill(/^password$/i, 'a fine password');
  fill(/^confirm password/i, 'a fine password');
}
const submit = () => fireEvent.click(screen.getByRole('button', { name: /create account/i }));

describe('SignupForm', () => {
  it('posts the invite and the fields, then goes home when signed in', async () => {
    answer(200, { ok: true, status: 'signedIn' });
    renderWithIntl(<SignupForm invite="tok" inviteStatus="ok" askPassword />);
    fillAll();
    submit();
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/signup');
    expect(JSON.parse(init.body)).toEqual({ invite: 'tok', name: 'Ben', email: 'ben@example.com', password: 'a fine password' });
  });

  it('open sign-up asks no password (it is chosen from the emailed link), then says "check your email"', async () => {
    answer(200, { ok: true, status: 'verify' });
    renderWithIntl(<SignupForm open />);
    expect(screen.queryByLabelText(/^password$/i)).toBeNull();
    expect(screen.getByText(/link to confirm your address and choose your password/)).toBeInTheDocument();
    fillAll(false);
    submit();
    expect(await screen.findByRole('status')).toHaveTextContent('ben@example.com');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ name: 'Ben', email: 'ben@example.com' });
    expect(replace).not.toHaveBeenCalled();
  });

  it('locks the email of a bound invite', () => {
    renderWithIntl(<SignupForm invite="tok" inviteStatus="ok" lockedEmail="ben@example.com" />);
    expect(screen.getByLabelText(/^email/i)).toHaveValue('ben@example.com');
    expect(screen.getByLabelText(/^email/i)).toHaveAttribute('readonly');
    expect(screen.getByText('This invite is for this address.')).toBeInTheDocument();
  });

  it('checks the fields before posting', async () => {
    renderWithIntl(<SignupForm invite="tok" inviteStatus="ok" askPassword />);
    fill(/^name/i, 'Ben');
    fill(/^email/i, 'ben@example.com');
    fill(/^password$/i, 'short');
    fill(/^confirm password/i, 'short');
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('at least 10 characters');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows the server refusal in an alert: an invite used meanwhile', async () => {
    answer(409, { error: 'invite_used' });
    renderWithIntl(<SignupForm invite="tok" inviteStatus="ok" />);
    fillAll(false);
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('already used');
  });

  it('explains a used or expired invite instead of showing the form', () => {
    renderWithIntl(<SignupForm inviteStatus="expired" />);
    expect(screen.getByRole('alert')).toHaveTextContent('expired');
    expect(screen.queryByRole('button', { name: /create account/i })).toBeNull();
  });

  it('says sign-up is by invite when closed, in German too', () => {
    renderWithIntl(<SignupForm />, 'de');
    expect(screen.getByRole('alert')).toHaveTextContent('Einladung');
    expect(screen.getByRole('link', { name: 'Anmelden' })).toHaveAttribute('href', '/login');
  });
});
