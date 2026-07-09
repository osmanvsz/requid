const maxLoggedErrorMessageLength = 4_000;
const maxLoggedErrorStackLength = 6_000;

function truncateLogString(value: string, maxLength: number) {
  if (value.length <= maxLength) {
    return value;
  }

  return `${value.slice(0, maxLength)}... [truncated ${value.length - maxLength} chars]`;
}

export function serializeLogError(error: unknown): unknown {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: truncateLogString(error.message, maxLoggedErrorMessageLength),
      stack:
        process.env.NODE_ENV === 'production' || !error.stack
          ? undefined
          : truncateLogString(error.stack, maxLoggedErrorStackLength),
      cause: error.cause ? serializeLogError(error.cause) : undefined,
    };
  }

  return error;
}

export function logServerInfo(scope: string, event: string, dims: Record<string, unknown> = {}) {
  console.log(`[${scope}] ${event}`, {
    timestamp: new Date().toISOString(),
    operation: event,
    ...dims,
  });
}

export function logServerError(scope: string, event: string, error: unknown, dims: Record<string, unknown> = {}) {
  console.error(`[${scope}] ${event}`, {
    timestamp: new Date().toISOString(),
    operation: event,
    ...dims,
    error: serializeLogError(error),
  });
}
