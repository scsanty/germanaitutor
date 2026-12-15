'use client';

import { createAuthClient } from 'better-auth/react';
import { magicLinkClient } from 'better-auth/client/plugins';
import { passkeyClient } from '@better-auth/passkey/client';

// Better Auth's browser client, on the same origin, with the passkey and magic-link actions (plan 8 Task 2).
export const authClient = createAuthClient({ plugins: [passkeyClient(), magicLinkClient()] });
