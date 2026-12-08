import { NextResponse, type NextRequest } from 'next/server';
import { funnelGuard } from '@/lib/funnelGuard';

// Next 16's proxy (formerly middleware). Only Funnel traffic is filtered: tailnet requests pass straight through.
export function proxy(request: NextRequest) {
  return funnelGuard(request, request.nextUrl.pathname) ?? NextResponse.next();
}
