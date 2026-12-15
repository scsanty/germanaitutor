import { SettingsPage } from '@/components/settings/SettingsPage';
import { requireUserPage } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function Settings() {
  const user = await requireUserPage('/settings');
  return <SettingsPage roles={user.roles} email={user.email} />;
}
