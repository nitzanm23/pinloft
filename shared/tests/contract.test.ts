/**
 * PinLoft: shared contract tests.
 *
 * The request schemas accept what the client sends and reject what the server must never pass to a
 * provider. The event-stream reader survives chunks that split anywhere.
 */

import { describe, expect, it } from "vitest";
import {
  MAX_CONTEXT_CHARS,
  MAX_IMAGE_PROMPT_CHARS,
  MAX_MESSAGE_CHARS,
  chatRequestSchema,
  formatSseData,
  imageRequestSchema,
  readSseData,
  streamEventSchema,
} from "../src/index.ts";

// --- Helpers ---
const user = (content: string) => ({ role: "user" as const, content });

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

async function collect(stream: ReadableStream<Uint8Array>) {
  const out: string[] = [];
  for await (const data of readSseData(stream)) out.push(data);
  return out;
}

// --- Chat requests ---
describe("chat request", () => {
  it("accepts a conversation that ends with the user", () => {
    const body = {
      messages: [
        { role: "system", content: "Be brief." },
        user("Hello"),
        { role: "assistant", content: "Hi!" },
        user("Plan a picnic"),
      ],
      model: "@cf/google/gemma-4-26b-a4b-it",
      temperature: 0.7,
    };
    expect(chatRequestSchema.safeParse(body).success).toBe(true);
  });

  it.each([
    ["no messages", { messages: [] }],
    ["a blank message", { messages: [user("   ")] }],
    ["an unknown role", { messages: [{ role: "admin", content: "hi" }] }],
    [
      "an assistant message last",
      { messages: [user("hi"), { role: "assistant", content: "ok" }] },
    ],
    [
      "a message that is too long",
      { messages: [user("x".repeat(MAX_MESSAGE_CHARS + 1))] },
    ],
    [
      "too much context",
      {
        messages: [
          user("x".repeat(MAX_MESSAGE_CHARS)),
          { role: "assistant", content: "x".repeat(MAX_MESSAGE_CHARS) },
          user("x".repeat(MAX_CONTEXT_CHARS - 2 * MAX_MESSAGE_CHARS + 1)),
        ],
      },
    ],
    ["a temperature out of range", { messages: [user("hi")], temperature: 9 }],
    ["an unexpected field", { messages: [user("hi")], max_tokens: 99_999 }],
  ])("rejects %s", (_name, body) => {
    expect(chatRequestSchema.safeParse(body).success).toBe(false);
  });
});

// --- Image requests ---
describe("image request", () => {
  it("accepts a prompt up to the limit", () => {
    const prompt = "x".repeat(MAX_IMAGE_PROMPT_CHARS);
    expect(imageRequestSchema.safeParse({ prompt }).success).toBe(true);
  });

  it("rejects a blank prompt, a long prompt, and extra fields", () => {
    for (const body of [
      { prompt: " " },
      { prompt: "x".repeat(MAX_IMAGE_PROMPT_CHARS + 1) },
      { prompt: "a fox", steps: 1000 },
    ])
      expect(imageRequestSchema.safeParse(body).success).toBe(false);
  });
});

// --- Event stream ---
describe("event stream", () => {
  it("round-trips events whose chunks split inside lines and fields", async () => {
    const text =
      formatSseData({ type: "start", model: "m" }) +
      formatSseData({ type: "delta", text: "Hel" }) +
      formatSseData({ type: "delta", text: "lo\n\nworld" }) +
      formatSseData({ type: "done", finishReason: "stop" });
    const chunks = text.match(/[\s\S]{1,7}/g) ?? [];

    const events = (await collect(streamOf(chunks))).map((data) =>
      streamEventSchema.parse(JSON.parse(data)),
    );

    expect(events.map((event) => event.type)).toEqual([
      "start",
      "delta",
      "delta",
      "done",
    ]);
    expect(events[2]).toEqual({ type: "delta", text: "lo\n\nworld" });
  });

  it("reads provider streams with comments, CRLF endings, and a final event without a blank line", async () => {
    const data = await collect(
      streamOf([": keep-alive\r\n\r\n", "data: one\r\n\r\ndata: tw", "o"]),
    );
    expect(data).toEqual(["one", "two"]);
  });

  it("keeps characters whole when a chunk ends inside one", async () => {
    const bytes = new TextEncoder().encode(
      formatSseData({ type: "delta", text: "שלום 👋" }),
    );
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        // Split every 3 bytes: Hebrew letters take 2 bytes and the emoji 4.
        for (let i = 0; i < bytes.length; i += 3)
          controller.enqueue(bytes.slice(i, i + 3));
        controller.close();
      },
    });
    const [data] = await collect(stream);
    expect(JSON.parse(data!)).toEqual({ type: "delta", text: "שלום 👋" });
  });

  it("joins an event's data lines", async () => {
    expect(await collect(streamOf(["data: a\ndata: b\n\n"]))).toEqual(["a\nb"]);
  });
});
