'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { CircleUser, LogOut } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { authClient } from '@/lib/auth/authClient';
import { cn } from '@/lib/utils';

export type ShellUser = { name: string; email: string };

// The signed-in user's menu in the shell: who is signed in, and sign out. Task 9 adds the account page link.
export function UserMenu({ user, showLabel = false }: { user: ShellUser; showLabel?: boolean }) {
  const t = useTranslations('auth.menu');
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    try {
      await authClient.signOut();
    } finally {
      router.replace('/login');
      router.refresh();
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t('label')}
        className={cn('flex items-center gap-3 rounded-lg px-3 py-2 text-text-muted transition-colors duration-200 motion-reduce:transition-none hover:bg-surface-raised hover:text-text')}
      >
        <CircleUser aria-hidden className="size-5 shrink-0" />
        {showLabel && <span className="truncate">{user.name}</span>}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuLabel className="flex flex-col">
          <span className="truncate">{user.name}</span>
          <span className="truncate text-xs font-normal text-text-muted">{user.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={busy} onSelect={() => void signOut()}>
          <LogOut aria-hidden />
          {busy ? t('signingOut') : t('signOut')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
