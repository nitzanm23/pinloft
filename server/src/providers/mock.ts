/**
 * PinLoft: mock provider.
 *
 * Runs the whole app without an AI account: replies stream word by word like a real model, and
 * images are drawn from the prompt as SVG patterns. The app labels it "Mock provider", so its
 * output is never mistaken for a model's. Used for local development and the tests.
 */

import type {
  AiProvider,
  ChatChunk,
  ChatInput,
  GeneratedImage,
  ImageInput,
} from "./types.ts";

export interface MockOptions {
  /** Pause between streamed words, in milliseconds (0 in tests). */
  delayMs?: number;
}

/**
 * Creates the mock provider.
 */
export function createMockProvider({
  delayMs = 35,
}: MockOptions = {}): AiProvider {
  return {
    async streamChat(input: ChatInput): Promise<AsyncIterable<ChatChunk>> {
      return stream(reply(input), delayMs, input.signal);
    },

    async generateImage({ prompt }: ImageInput): Promise<GeneratedImage> {
      return {
        bytes: new TextEncoder().encode(pattern(prompt)),
        mimeType: "image/svg+xml",
      };
    },
  };
}

// --- Replies ---
/** An honest reply: it says it is not from a model, and shows how the request travelled. */
function reply({ messages, model, temperature }: ChatInput): string {
  const question = messages.at(-1)?.content.trim() ?? "";
  const words = question.split(/\s+/).filter(Boolean).length;
  const history = messages.filter(
    (message) => message.role !== "system",
  ).length;
  const persona = messages.some((message) => message.role === "system");

  const others = history - 1;
  const table = [
    "| Step | Where | What happened |",
    "| --- | --- | --- |",
    `| 1 | Browser | Your ${words}-word message was checked against the shared Zod schema and sent with ${others} earlier ${others === 1 ? "message" : "messages"}${persona ? " and the persona's instruction" : ""}. |`,
    `| 2 | Express | The server validated it again, applied the rate limits, and chose \`${model}\` at temperature ${temperature}. |`,
    "| 3 | Stream | The reply came back as Server-Sent Events, one word at a time. |",
  ].join("\n");
  const events = [
    "```text",
    `data: {"type":"start","model":"${model}"}`,
    'data: {"type":"delta","text":"**Mock "}',
    'data: {"type":"delta","text":"provider.** "}',
    "...",
    'data: {"type":"done","finishReason":"stop"}',
    "```",
  ].join("\n");

  return [
    "**Mock provider.** No AI model wrote this reply; the server generated it to show how PinLoft handles a message.",
    "### How your message travelled",
    table,
    "### The events your browser read",
    events,
    "For real answers, set `AI_PROVIDER=cloudflare` in `server/.env` with your Cloudflare account ID and API token.",
  ].join("\n\n");
}

async function* stream(
  text: string,
  delayMs: number,
  signal: AbortSignal,
): AsyncGenerator<ChatChunk> {
  // Words keep their following spaces and newlines, so the joined stream is the exact text.
  for (const piece of text.match(/\S+\s*/g) ?? []) {
    signal.throwIfAborted();
    if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
    yield { type: "text", text: piece };
  }
  yield { type: "finish", reason: "stop" };
}

// --- Images ---
/** A deterministic pattern of soft circles whose colors and layout come from the prompt. */
function pattern(prompt: string): string {
  let seed = [...prompt].reduce(
    (hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0,
    7,
  );
  const next = () => {
    seed = (seed * 1_664_525 + 1_013_904_223) >>> 0;
    return seed / 2 ** 32;
  };
  const hue = Math.floor(next() * 360);
  const circles = Array.from({ length: 9 }, () => {
    const x = Math.round(next() * 1024);
    const y = Math.round(next() * 1024);
    const r = Math.round(120 + next() * 260);
    const h = (hue + Math.round(next() * 120) - 60 + 360) % 360;
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="hsl(${h} 70% 62%)" opacity="0.55"/>`;
  });
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">',
    `<rect width="1024" height="1024" fill="hsl(${hue} 45% 18%)"/>`,
    '<g style="mix-blend-mode:screen">',
    ...circles,
    "</g>",
    "</svg>",
  ].join("");
}
