import { credentialId, verifyCredentialJwt } from '@/lib/badges/credential';
import { factsOf, invalidPage, validPage, VERIFY_CSP } from '@/lib/badges/verifyPage';
import { db, isCertificateId, publicHeaders, storedCredential } from '../../badgeRoutes';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

function html(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { ...publicHeaders('text/html; charset=utf-8'), 'Content-Security-Policy': VERIFY_CSP, 'X-Content-Type-Options': 'nosniff' },
  });
}

// B4: the human verification page, as a self-contained route handler. It verifies the stored credential, or a
// JWT passed as ?jwt= (which must be the credential of this id). Anything wrong is "Not valid", never a 500.
export async function GET(request: Request, props: Ctx): Promise<Response> {
  try {
    const { id } = await props.params;
    if (!isCertificateId(id)) return html(invalidPage(), 404);
    const passed = new URL(request.url).searchParams.get('jwt');
    const jwt = passed ?? storedCredential(id)?.credentialJwt;
    if (!jwt) return html(invalidPage(), 404);
    const result = await verifyCredentialJwt(db(), jwt);
    // The credential's own id ends in /badges/credentials/<id>, whatever base URL it was issued under.
    if (!result.valid || !result.credential.id?.endsWith(credentialId('', id))) return html(invalidPage());
    const facts = factsOf(result.credential);
    return html(facts ? validPage(facts) : invalidPage());
  } catch (err) {
    console.error('Verifying a badge failed:', err);
    return html(invalidPage());
  }
}
