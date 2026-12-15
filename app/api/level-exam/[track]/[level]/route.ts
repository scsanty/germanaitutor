import { isTrack, LEVELS } from '@/lib/tutoring/levels';
import type { CefrLevel, Track } from '@/lib/types';
import { badRequest, readBody, respond, sittings } from '../../respond';
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ track: string; level: string }> };

// S19: any track and an uppercase CEFR level (`/exam/telc/B1`), not only the profile's active one.
async function nodeOf(props: Ctx): Promise<{ track: Track; level: CefrLevel } | null> {
  const { track, level } = await props.params;
  return isTrack(track) && (LEVELS as readonly string[]).includes(level) ? { track, level: level as CefrLevel } : null;
}

// GET → the exam node's state and its blocks.
export async function GET(_request: Request, props: Ctx) {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const node = await nodeOf(props);
  if (!node) return badRequest('Unknown track or level');
  return respond(() => sittings(user.id).node(node.track, node.level));
}

// POST { block: 'written' | 'oral' } → the sitting started (or the one already running for that block).
export async function POST(request: Request, props: Ctx) {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const node = await nodeOf(props);
  if (!node) return badRequest('Unknown track or level');
  const body = await readBody(request);
  const block = body?.block;
  if (block !== 'written' && block !== 'oral') return badRequest("block must be 'written' or 'oral'");
  return respond(() => sittings(user.id).start(node.track, node.level, block));
}
