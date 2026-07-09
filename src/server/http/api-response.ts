/**
 * Consistent JSON Responses for server.handlers.
 * Avoid duplicating `Response.json` and status in each endpoint.
 */

export function jsonOk<T>(body: T, init?: ResponseInit) {
  return Response.json(body, { status: 200, ...init });
}

export function jsonCreated<T>(body: T, init?: ResponseInit) {
  return Response.json(body, { status: 201, ...init });
}

export function jsonError(message: string, status: number, extras?: Record<string, unknown>) {
  return Response.json({ error: message, ...extras }, { status, headers: { 'Content-Type': 'application/json' } });
}
