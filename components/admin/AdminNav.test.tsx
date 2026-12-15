import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { delayedResponse } from '@/test/delayedResponse';
import { AdminNav, NOTIFICATIONS_CHANGED } from './AdminNav';

let pathname = '/admin/curriculum';
vi.mock('next/navigation', () => ({ usePathname: () => pathname, useRouter: () => ({ push: vi.fn() }) }));

describe('AdminNav', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    pathname = '/admin/curriculum';
  });

  it('links Notifications with the unread count, and Settings', async () => {
    const counts = [{ unread: 3 }, { unread: 0 }];
    const fetchMock = vi.fn(() => delayedResponse(counts.shift()));
    vi.stubGlobal('fetch', fetchMock);
    render(<AdminNav roles={['owner', 'content_admin', 'student']} />);
    expect(await screen.findByRole('link', { name: 'Notifications 3 unread' })).toHaveAttribute('href', '/admin/notifications');
    expect(screen.getByRole('option', { name: 'Notifications (3 unread)' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/admin/settings');
    expect(screen.getByRole('link', { name: 'Exams' })).toHaveAttribute('href', '/admin/exams');
    expect(fetchMock).toHaveBeenCalledWith('/api/admin/notifications/count');

    act(() => {
      window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
    });
    expect(await screen.findByRole('link', { name: 'Notifications' })).toBeInTheDocument();
  });

  it('links only the sections the roles open (preflight S8)', () => {
    vi.stubGlobal('fetch', vi.fn(() => delayedResponse({ unread: 0 })));
    const { unmount } = render(<AdminNav roles={['content_admin', 'student']} />);
    expect(screen.getByRole('link', { name: 'Curriculum' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Exams' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument();
    unmount();
    pathname = '/admin/users';
    render(<AdminNav roles={['owner', 'student']} />);
    expect(screen.getByRole('link', { name: 'Users' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Curriculum' })).not.toBeInTheDocument();
  });
});
