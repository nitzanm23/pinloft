/**
 * PinLoft: Server-Sent Events.
 *
 * Writes and reads the text/event-stream format. The server reads its AI provider's stream with
 * readSseData and writes its own with formatSseData. The client reads the server's stream with the
 * same readSseData. Chunks can split anywhere, even inside a line, so the reader buffers until a
 * full event has arrived.
 */

/**
 * Formats one event carrying a JSON payload.
 */
export function formatSseData(payload: unknown): string {
  return `data: ${JSON.stringify(payload)}\n\n`;
}

/**
 * Yields the data of each event in a byte stream, in order. Comment lines and other fields are
 * skipped. An event with several data lines is joined with newlines, as the standard requires.
 */
export async function* readSseData(
  stream: ReadableStream<Uint8Array>,
): AsyncGenerator<string> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      // stream: true keeps a character split across two chunks intact.
      buffer += decoder.decode(value, { stream: true });
      // Events end with a blank line; \r\n and \r are valid line endings too.
      const events = buffer.split(/\r\n\r\n|\n\n|\r\r/);
      buffer = events.pop() ?? "";
      for (const event of events) {
        const data = dataOf(event);
        if (data !== null) yield data;
      }
    }
    const data = dataOf(buffer + decoder.decode());
    if (data !== null) yield data;
  } finally {
    reader.releaseLock();
  }
}

// --- Parsing ---
function dataOf(event: string): string | null {
  const lines = event
    .split(/\r\n|\n|\r/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).replace(/^ /, ""));
  return lines.length ? lines.join("\n") : null;
}
