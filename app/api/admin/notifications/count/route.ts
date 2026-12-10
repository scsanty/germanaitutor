import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createNotificationService } from '@/lib/services/notificationService';
import { adminGuard } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

// GET → { unread }, for the bell in the admin sub-navigation.
export async function GET() {
  const admin = await adminGuard(['owner', 'content_admin']);
  if (admin instanceof Response) return admin;
  return NextResponse.json({ unread: createNotificationService(getDb()).unreadCount() });
}
