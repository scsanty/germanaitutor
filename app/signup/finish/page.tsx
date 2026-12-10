import { FinishSignupForm } from '@/components/auth/FinishSignupForm';

export const dynamic = 'force-dynamic';

// Public (proxy): the link from the sign-up email. Nothing is checked or spent on GET; the form posts the token.
export default async function FinishSignupPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  return <FinishSignupForm token={typeof token === 'string' ? token : ''} />;
}
