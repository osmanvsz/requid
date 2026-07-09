import { createServerFn } from '@tanstack/react-start';
import { getRequestHeaders } from '@tanstack/react-start/server';

import { auth } from '#/lib/auth';

export type GetSessionResult =
  | { ok: true; session: NonNullable<Awaited<ReturnType<typeof auth.api.getSession>>> }
  | { ok: false; reason: 'unauthenticated' | 'server_error' };

export const getSession = createServerFn({ method: 'GET' }).handler(async (): Promise<GetSessionResult> => {
  try {
    const headers = getRequestHeaders();
    const session = await auth.api.getSession({ headers });
    if (!session) return { ok: false, reason: 'unauthenticated' };
    return { ok: true, session };
  } catch {
    return { ok: false, reason: 'server_error' };
  }
});

export const ensureSession = createServerFn({ method: 'GET' }).handler(async () => {
  const headers = getRequestHeaders();
  const session = await auth.api.getSession({ headers });

  if (!session) {
    throw new Error('Unauthorized');
  }

  return session;
});
