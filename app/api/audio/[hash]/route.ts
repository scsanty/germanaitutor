import { getDb } from '@/lib/db/client';
import { isAudioHash, statAudio } from '@/lib/audio/audioStore';
import { createAudioService } from '@/lib/services/audioService';
import { parseRange } from '@/lib/http/byteRange';
import { errorBody } from '@/lib/tutoring/errorCodes';
import { guardUser } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

// S13: an upload or a regenerate replaces the bytes behind the same URL, so the browser must revalidate
// (no-cache) and the ETag lets an unchanged clip answer 304. The job's updated_at is part of the tag,
// so a same-size replacement within a coarse (exFAT) mtime still gets a new one.
function etagOf(stat: { size: number; mtimeMs: number }, version: string | null): string {
  const v = version ? Date.parse(version) : NaN;
  return `"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}-${Number.isNaN(v) ? '0' : v.toString(16)}"`;
}

function matches(ifNoneMatch: string | null, etag: string): boolean {
  if (!ifNoneMatch) return false;
  return ifNoneMatch.split(',').some((t) => {
    const tag = t.trim().replace(/^W\//, '');
    return tag === '*' || tag === etag;
  });
}

export async function GET(request: Request, props: { params: Promise<{ hash: string }> }) {
  const user = await guardUser();
  if (user instanceof Response) return user;
  const { hash } = await props.params;
  if (!isAudioHash(hash)) return Response.json(errorBody('Invalid audio id', 'bad_request'), { status: 400 });

  const audio = createAudioService(getDb());
  const known = statAudio(hash);
  if (known) {
    const etag = etagOf(known, audio.version(hash));
    if (matches(request.headers.get('if-none-match'), etag)) {
      return new Response(null, { status: 304, headers: { ETag: etag, 'Cache-Control': 'private, no-cache' } });
    }
  }

  const buf = await audio.getOrRender(hash);
  if (!buf) return Response.json(errorBody('This audio is not available right now', 'audio_unavailable'), { status: 503 });

  const stat = statAudio(hash);
  const headers: Record<string, string> = {
    'Content-Type': 'audio/ogg',
    'Cache-Control': 'private, no-cache',
    'Accept-Ranges': 'bytes',
  };
  if (stat && stat.size === buf.length) headers.ETag = etagOf(stat, audio.version(hash));

  const range = parseRange(request.headers.get('range'), buf.length);
  if (range === 'unsatisfiable') {
    return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${buf.length}` } });
  }
  if (range) {
    const part = buf.subarray(range.start, range.end + 1);
    return new Response(new Uint8Array(part), {
      status: 206,
      headers: { ...headers, 'Content-Range': `bytes ${range.start}-${range.end}/${buf.length}`, 'Content-Length': String(part.length) },
    });
  }
  return new Response(new Uint8Array(buf), { headers: { ...headers, 'Content-Length': String(buf.length) } });
}
