import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { createProfileService, ProfileUpdateError } from '@/lib/services/profileService';
import { errorBody } from '@/lib/tutoring/errorCodes';
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const service = createProfileService(getDb(), { userId: user.id });
  return NextResponse.json(service.getProfile());
}

export async function PATCH(request: Request) {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const body = await request.json();
  const service = createProfileService(getDb(), { userId: user.id });
  try {
    return NextResponse.json(service.updateProfile(body));
  } catch (err) {
    if (err instanceof ProfileUpdateError) return NextResponse.json(errorBody(err.message, err.code, err.params), { status: 400 });
    throw err;
  }
}
