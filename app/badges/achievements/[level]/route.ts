import { buildAchievement, CONTEXTS } from '@/lib/badges/credential';
import { isCefrLevel } from '@/lib/tutoring/levels';
import { baseUrl, json, notFound } from '../../badgeRoutes';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ level: string }> };

// The Achievement of one level, the same object every credential of that level embeds.
export async function GET(_request: Request, props: Ctx): Promise<Response> {
  const { level } = await props.params;
  if (!isCefrLevel(level)) return notFound();
  return json({ '@context': CONTEXTS, ...buildAchievement(baseUrl(), level) });
}
