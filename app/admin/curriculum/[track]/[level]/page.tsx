import { requireRolePage } from '@/lib/auth/session';
import { TrackLevelStructure } from '@/components/admin/TrackLevelStructure';
import type { Track, CefrLevel } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function AdminTrackLevelPage(props: { params: Promise<{ track: string; level: string }> }) {
  const params = await props.params;
  await requireRolePage('content_admin', `/admin/curriculum/${encodeURIComponent(params.track)}/${encodeURIComponent(params.level)}`);
  return <TrackLevelStructure track={params.track as Track} level={params.level as CefrLevel} />;
}
