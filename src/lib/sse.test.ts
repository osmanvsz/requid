import { describe, expect, it } from 'vitest';

import { readJsonSseEvents } from './sse';

function responseFromChunks(chunks: string[]) {
  const encoder = new TextEncoder();

  return new Response(
    new ReadableStream({
      start(controller) {
        chunks.forEach((chunk) => controller.enqueue(encoder.encode(chunk)));
        controller.close();
      },
    }),
  );
}

describe('readJsonSseEvents', () => {
  it('parses JSON SSE events split across chunks', async () => {
    const response = responseFromChunks([
      'event: title-delta\ndata: {"title":"Control',
      ' de acceso"}\n\nevent: done\ndata: {"ok":true}\n\n',
    ]);
    const events: Array<{ event: string; data: unknown }> = [];

    for await (const event of readJsonSseEvents(response)) {
      events.push(event);
    }

    expect(events).toEqual([
      { event: 'title-delta', data: { title: 'Control de acceso' } },
      { event: 'done', data: { ok: true } },
    ]);
  });
});
