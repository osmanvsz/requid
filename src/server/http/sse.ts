export type JsonSseWriter = {
  event: (event: string, data?: unknown) => Promise<void>;
};

function toErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Ocurrio un error inesperado.';
}

function encodeJsonSseEvent(event: string, data: unknown) {
  return `event: ${event}\ndata: ${JSON.stringify(data ?? {})}\n\n`;
}

export function jsonSseResponse(run: (writer: JsonSseWriter) => Promise<void>, options: { signal?: AbortSignal } = {}) {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      let closed = false;

      const close = () => {
        if (closed) {
          return;
        }

        closed = true;
        try {
          controller.close();
        } catch {
          // The stream may already be closed if the client disconnected.
        }
      };

      options.signal?.addEventListener('abort', close, { once: true });

      const writer: JsonSseWriter = {
        event: async (event, data) => {
          if (closed || options.signal?.aborted) {
            return;
          }

          controller.enqueue(encoder.encode(encodeJsonSseEvent(event, data)));
        },
      };

      void run(writer)
        .catch(async (error: unknown) => {
          await writer.event('error', { message: toErrorMessage(error) });
        })
        .finally(close);
    },
  });

  return new Response(stream, {
    headers: {
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'Content-Type': 'text/event-stream; charset=utf-8',
      'X-Accel-Buffering': 'no',
    },
  });
}
