import { getRequestHeaders } from '@tanstack/react-start/server';
import { auth } from '#/lib/auth';

/**
 * Validates the current request has an authenticated session.
 * Call from any server function handler to enforce auth.
 * Throws if the session is missing or invalid.
 */
export async function requireSession() {
  const headers = getRequestHeaders();
  const session = await auth.api.getSession({ headers });

  if (!session) {
    throw new Error('Unauthorized');
  }

  return session;
}
