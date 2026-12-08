/**
 * PinLoft: client test helpers.
 *
 * A server configuration as the API sends it, and fake API responses built from the shared
 * contract, so the client is tested against the same shapes the server produces.
 */

import {
  formatSseData,
  type ConfigResponse,
  type StreamEvent,
} from "@pinloft/shared";

export const config: ConfigResponse = {
  provider: { id: "cloudflare", label: "Cloudflare Workers AI" },
  chat: {
    models: [
      { id: "@cf/google/gemma-4-26b-a4b-it", label: "Gemma 4 26B" },
      {
        id: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        label: "Llama 3.3 70B",
      },
    ],
    defaultModel: "@cf/google/gemma-4-26b-a4b-it",
  },
  image: {
    models: [
      { id: "@cf/black-forest-labs/flux-1-schnell", label: "FLUX.1 schnell" },
    ],
    defaultModel: "@cf/black-forest-labs/flux-1-schnell",
  },
};

/** A streamed reply as the server sends it. */
export function sseResponse(events: StreamEvent[]): Response {
  return new Response(events.map(formatSseData).join(""), {
    headers: { "Content-Type": "text/event-stream" },
  });
}

/** A reply that streams the given words, then ends. */
export function replyOf(...words: string[]): Response {
  return sseResponse([
    { type: "start", model: config.chat.defaultModel },
    ...words.map((text) => ({ type: "delta" as const, text })),
    { type: "done", finishReason: "stop" },
  ]);
}

/** A JSON error as the server sends it. */
export function errorResponse(
  status: number,
  code: string,
  message: string,
): Response {
  return Response.json({ error: { code, message } }, { status });
}

/** A promise with its resolve function, to hold a response until the test releases it. */
export function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}
