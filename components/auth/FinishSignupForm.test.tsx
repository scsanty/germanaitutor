import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderWithIntl } from '@/test/renderWithIntl';

const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace, refresh: vi.fn(), push: vi.fn() }) }));

import { FinishSignupForm } from './FinishSignupForm';

const fetchMock = vi.fn();
beforeEach(() => {
  replace.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
const answer = (status: number, body: unknown) => fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
function choose(password: string, confirm = password) {
  fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: password } });
  fireEvent.change(screen.getByLabelText(/^confirm password/i), { target: { value: confirm } });
  fireEvent.click(screen.getByRole('button', { name: /save and sign in/i }));
}

describe('FinishSignupForm (the emailed link)', () => {
  it('posts the token with the chosen password and goes home once signed in', async () => {
    answer(200, { ok: true, status: 'signedIn' });
    renderWithIntl(<FinishSignupForm token="tok" />);
    choose('a fine password');
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
    expect(fetchMock.mock.calls[0][0]).toBe('/api/signup/finish');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ token: 'tok', password: 'a fine password' });
  });

  it('checks the password before posting', async () => {
    renderWithIntl(<FinishSignupForm token="tok" />);
    choose('a fine password', 'another one!!');
    expect(await screen.findByRole('alert')).toHaveTextContent('do not match');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('explains a used or expired link (410), in German too', async () => {
    answer(410, { error: 'link_invalid' });
    renderWithIntl(<FinishSignupForm token="tok" />, 'de');
    fireEvent.change(screen.getByLabelText(/^passwort$/i), { target: { value: 'a fine password' } });
    fireEvent.change(screen.getByLabelText(/^passwort bestätigen/i), { target: { value: 'a fine password' } });
    fireEvent.click(screen.getByRole('button', { name: /speichern und anmelden/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('abgelaufen');
  });

  it('without a token, says the link is not valid and cannot submit', () => {
    renderWithIntl(<FinishSignupForm token="" />);
    expect(screen.getByRole('alert')).toHaveTextContent('expired or was already used');
    expect(screen.getByRole('button', { name: /save and sign in/i })).toBeDisabled();
  });

  it('a disabled account gets its password but is sent to sign in', async () => {
    answer(200, { ok: true, status: 'done' });
    renderWithIntl(<FinishSignupForm token="tok" />);
    choose('a fine password');
    expect(await screen.findByRole('status')).toHaveTextContent('Your password is set');
    expect(replace).not.toHaveBeenCalled();
  });
});
