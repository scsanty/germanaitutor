import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { UsersAdmin } from './UsersAdmin';

const OWNER = { id: 'o1', email: 'owner@example.com', name: 'Olga', roles: ['content_admin', 'owner', 'student'], verified: true, disabled: false, lastSignIn: '2026-12-05T10:00:00.000Z', createdAt: '' };
const SAM = { id: 's1', email: 'sam@example.com', name: 'Sam', roles: ['student'], verified: false, disabled: false, lastSignIn: null, createdAt: '' };
const INVITE = { id: 'i1', email: 'ben@example.com', roles: ['student'], createdAt: '', expiresAt: '2026-12-17T00:00:00.000Z' };

let state: { users: unknown[]; invites: unknown[]; signup: { open: boolean; emailSetUp: boolean } };
const calls: { method: string; url: string; body?: unknown }[] = [];
let nextFailure: { status: number; body: unknown } | null = null;

beforeEach(() => {
  state = { users: [OWNER, SAM], invites: [INVITE], signup: { open: false, emailSetUp: true } };
  calls.length = 0;
  nextFailure = null;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    if (method === 'GET') return new Response(JSON.stringify(state));
    calls.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (nextFailure) return new Response(JSON.stringify(nextFailure.body), { status: nextFailure.status });
    if (url === '/api/admin/invites') return new Response(JSON.stringify({ id: 'i2', url: 'http://localhost:3000/signup?invite=abc', emailed: false }), { status: 201 });
    return new Response(JSON.stringify({ ok: true }));
  }));
});

const row = async (email: string) => (await screen.findByText(email)).closest('tr')!;

describe('UsersAdmin', () => {
  it('shows each user with roles, status and last sign-in; no self-actions for the Owner', async () => {
    render(<UsersAdmin selfId="o1" />);
    const owner = await row('owner@example.com');
    expect(within(owner).getByLabelText('Owner for owner@example.com')).toBeChecked();
    expect(within(owner).queryByRole('button', { name: /delete/i })).toBeNull();
    expect(within(owner).getByText('2026-12-05 10:00')).toBeInTheDocument();
    const sam = await row('sam@example.com');
    expect(within(sam).getByLabelText('Owner for sam@example.com')).not.toBeChecked();
    expect(within(sam).getByLabelText('Student for sam@example.com')).toBeDisabled();
    expect(within(sam).getByText('Never')).toBeInTheDocument();
    expect(within(sam).getByText('Unverified')).toBeInTheDocument();
    expect(within(owner).queryByText('Unverified')).toBeNull();
  });

  it('grants a role with a PATCH, and shows the server refusal for the last Owner', async () => {
    render(<UsersAdmin selfId="o1" />);
    fireEvent.click(within(await row('sam@example.com')).getByLabelText('Content admin for sam@example.com'));
    await waitFor(() => expect(calls[0]).toEqual({ method: 'PATCH', url: '/api/admin/users/s1', body: { roles: ['student', 'content_admin'] } }));
    nextFailure = { status: 409, body: { error: 'last_owner', message: 'At least one Owner must remain. Make someone else an Owner first.' } };
    fireEvent.click(within(await row('owner@example.com')).getByLabelText('Owner for owner@example.com'));
    expect(await screen.findByRole('alert')).toHaveTextContent('At least one Owner must remain');
  });

  it('disables, and deletes only after confirming', async () => {
    render(<UsersAdmin selfId="o1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Disable sam@example.com' }));
    await waitFor(() => expect(calls[0]).toEqual({ method: 'PATCH', url: '/api/admin/users/s1', body: { disabled: true } }));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    fireEvent.click(screen.getByRole('button', { name: 'Delete sam@example.com' }));
    expect(calls).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Delete sam@example.com' }));
    await waitFor(() => expect(calls[1]).toEqual({ method: 'DELETE', url: '/api/admin/users/s1', body: undefined }));
    confirm.mockRestore();
  });

  it('creates an invite in the dialog and shows the link with a copy button', async () => {
    const writeText = vi.fn(async () => {});
    Object.assign(navigator, { clipboard: { writeText } });
    render(<UsersAdmin selfId="o1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Invite' }));
    fireEvent.change(screen.getByLabelText(/email \(optional\)/i), { target: { value: 'ben@example.com' } });
    fireEvent.click(within(screen.getByRole('dialog')).getByLabelText('Content admin'));
    fireEvent.click(screen.getByRole('button', { name: 'Create invite' }));
    await waitFor(() => expect(screen.getByLabelText('Invite link')).toHaveValue('http://localhost:3000/signup?invite=abc'));
    expect(calls[0]).toEqual({ method: 'POST', url: '/api/admin/invites', body: { email: 'ben@example.com', roles: ['content_admin'], expiresInDays: 7 } });
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('http://localhost:3000/signup?invite=abc'));
    expect(screen.getByRole('status')).toHaveTextContent('Copied.');
  });

  it('revokes a pending invite', async () => {
    render(<UsersAdmin selfId="o1" />);
    expect(await screen.findByText(/ben@example.com · student/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Revoke' }));
    await waitFor(() => expect(calls[0]).toMatchObject({ method: 'DELETE', url: '/api/admin/invites/i1' }));
  });

  it('turns open sign-up on, and keeps the switch off while email is not set up', async () => {
    const { unmount } = render(<UsersAdmin selfId="o1" />);
    fireEvent.click(await screen.findByRole('switch'));
    await waitFor(() => expect(calls[0]).toEqual({ method: 'PUT', url: '/api/admin/users/signup', body: { open: true } }));
    unmount();
    state.signup = { open: false, emailSetUp: false };
    render(<UsersAdmin selfId="o1" />);
    expect(await screen.findByRole('switch')).toBeDisabled();
    expect(screen.getByText(/needs email \(SMTP\)/)).toBeInTheDocument();
  });
});
