// components/settings/AccountDataCard.test.tsx
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderWithIntl } from '@/test/renderWithIntl';
import { AccountDataCard } from './AccountDataCard';

// Task 9: "Download my data" and "Delete my account" (confirmed by typing the account's email).
const EMAIL = 'anna@example.com';
let fetchMock: ReturnType<typeof vi.fn>;
const answer = (ok: boolean, status: number, body: unknown) => Promise.resolve({ ok, status, json: async () => body });

beforeEach(() => {
  fetchMock = vi.fn(() => answer(true, 200, { ok: true }));
  vi.stubGlobal('fetch', fetchMock);
});

describe('AccountDataCard', () => {
  it('offers the personal export as a download link', () => {
    renderWithIntl(<AccountDataCard email={EMAIL} />);
    const link = screen.getByRole('link', { name: 'Download my data' });
    expect(link).toHaveAttribute('href', '/api/me/export');
    expect(link).toHaveAttribute('download');
  });

  it('deletes only once the account email is typed, and sends the typed email', async () => {
    renderWithIntl(<AccountDataCard email={EMAIL} />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete my account' }));
    expect(screen.getByText(/anna@example\.com/)).toBeInTheDocument();
    const confirm = screen.getByRole('button', { name: 'Delete my account for good' });
    const field = screen.getByLabelText('Type your email to confirm');
    expect(confirm).toBeDisabled();
    fireEvent.change(field, { target: { value: 'anna@example' } });
    expect(confirm).toBeDisabled();
    fireEvent.click(confirm);
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.change(field, { target: { value: 'Anna@Example.com' } });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith('/api/me', expect.objectContaining({ method: 'DELETE', body: JSON.stringify({ email: 'Anna@Example.com' }) })),
    );
  });

  it('says why a deletion was refused (the last Owner), in the interface language', async () => {
    fetchMock.mockImplementation(() => answer(false, 409, { error: 'At least one Owner must remain.', code: 'last_owner' }));
    renderWithIntl(<AccountDataCard email={EMAIL} />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete my account' }));
    fireEvent.change(screen.getByLabelText('Type your email to confirm'), { target: { value: EMAIL } });
    fireEvent.click(screen.getByRole('button', { name: 'Delete my account for good' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('You are the only Owner');
    expect(screen.getByRole('button', { name: 'Delete my account for good' })).toBeEnabled();
  });

  it('can be cancelled, which clears the typed email', () => {
    renderWithIntl(<AccountDataCard email={EMAIL} />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete my account' }));
    fireEvent.change(screen.getByLabelText('Type your email to confirm'), { target: { value: EMAIL } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete my account' }));
    expect(screen.getByLabelText('Type your email to confirm')).toHaveValue('');
  });
});
