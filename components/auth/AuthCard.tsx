import type { ReactNode } from 'react';
import { Logo } from '@/components/brand/Logo';
import { LegalLinks } from '@/components/legal/LegalLinks';
import { Card, CardContent, CardHeader } from '@/components/ui/card';

// The centred card the sign-in and setup pages share (they render without the app shell).
export function AuthCard({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh place-items-center px-4 py-8">
      <div className="flex w-full max-w-sm flex-col gap-2">
        <Card className="w-full">
          <CardHeader className="justify-items-center text-center">
            <Logo className="w-full max-w-64" />
            <h1 className="text-xl font-bold">{title}</h1>
            {intro && <p className="text-sm text-text-muted">{intro}</p>}
          </CardHeader>
          <CardContent>{children}</CardContent>
        </Card>
        <LegalLinks />
      </div>
    </div>
  );
}
