import { getDb } from "@/lib/db/client";
import { createFreestyleService } from "@/lib/services/freestyleService";
import { respond } from "../respond";
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const level = new URL(request.url).searchParams.get("level");
  return respond(() => ({
    grammarTopics: createFreestyleService(getDb(), { userId: user.id }).grammarTopics(level),
  }));
}
