'use client';

import { createAuthClient } from 'better-auth/react';

// Better Auth's browser client, on the same origin. Task 2 adds the passkey and magic-link client plugins.
export const authClient = createAuthClient();
