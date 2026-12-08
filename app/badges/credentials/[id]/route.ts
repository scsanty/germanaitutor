import { bakePng } from '@/lib/badges/bakePng';
import { notFound, publicHeaders, readBadgePng, storedCredential } from '../../badgeRoutes';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

// The signed credential (application/vc+jwt), or, for <id>.png, the badge image with it baked in.
export async function GET(_request: Request, props: Ctx): Promise<Response> {
  const { id } = await props.params;
  const png = id.endsWith('.png');
  const stored = storedCredential(png ? id.slice(0, -'.png'.length) : id);
  if (!stored) return notFound();
  if (!png) return new Response(stored.credentialJwt, { headers: publicHeaders('application/vc+jwt') });
  try {
    const baked = bakePng(readBadgePng(), stored.credentialJwt);
    return new Response(new Uint8Array(baked), {
      headers: { ...publicHeaders('image/png'), 'Content-Disposition': `attachment; filename="nadoch-badge-${stored.id}.png"` },
    });
  } catch (err) {
    console.error('Baking the badge PNG failed:', err);
    return new Response('Unavailable', { status: 503, headers: publicHeaders('text/plain; charset=utf-8') });
  }
}
