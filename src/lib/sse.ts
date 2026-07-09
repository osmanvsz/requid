export type JsonSseEvent<TData = unknown> = {
  event: string;
  data: TData;
};

function parseJsonSseBlock(block: string): JsonSseEvent | null {
  const lines = block.split(/\r?\n/);
  let event = 'message';
  const dataLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith('event:')) {
      event = line.slice('event:'.length).trim();
      continue;
    }

    if (line.startsWith('data:')) {
      dataLines.push(line.slice('data:'.length).trimStart());
    }
  }

  if (dataLines.length === 0) {
    return null;
  }

  const rawData = dataLines.join('\n');

  return {
    event,
    data: rawData ? JSON.parse(rawData) : null,
  };
}

export async function* readJsonSseEvents(response: Response): AsyncGenerator<JsonSseEvent> {
  if (!response.body) {
    throw new Error('Response has no readable body');
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let result = await reader.read();

  while (!result.done) {
    buffer += decoder.decode(result.value, { stream: true });
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() ?? '';

    for (const block of blocks) {
      const event = parseJsonSseBlock(block);
      if (event) {
        yield event;
      }
    }

    result = await reader.read();
  }

  buffer += decoder.decode();
  const event = parseJsonSseBlock(buffer);
  if (event) {
    yield event;
  }
}
