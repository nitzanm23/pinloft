/**
 * PinLoft: generation tests.
 *
 * Sending, streaming, stopping, failing, retrying, and regenerating, against a fake fetch that
 * answers like the real server.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_CONTEXT_CHARS, type ChatRequest } from "@pinloft/shared";
import { useConversations } from "../src/state/conversations.ts";
import { MAX_PASSAGE_CHARS, conversationSchema } from "../src/state/model.ts";
import { buildContext, useGeneration } from "../src/state/generation.ts";
import type { Message } from "../src/state/model.ts";
import { BUILT_IN_PERSONAS } from "../src/state/personas.ts";
import { useServer } from "../src/state/server.ts";
import { useSettings } from "../src/state/settings.ts";
import { savedImages } from "./fake-image-store.ts";
import {
  config,
  deferred,
  errorResponse,
  replyOf,
  sseResponse,
} from "./helpers.ts";

vi.mock("../src/lib/image-store.ts", () => ({
  saveImage: async (id: string, blob: Blob) => void savedImages.set(id, blob),
  loadImage: async (id: string) => savedImages.get(id),
  deleteImages: async (ids: string[]) =>
    ids.forEach((id) => savedImages.delete(id)),
  clearImages: async () => savedImages.clear(),
}));

// --- Helpers ---
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  useServer.setState({ status: "online", config });
});

const generation = () => useGeneration.getState();
const conversations = () => useConversations.getState().conversations;
const sentBody = (call = 0) =>
  JSON.parse(String(fetchMock.mock.calls[call]![1]?.body)) as ChatRequest;
const settled = () => vi.waitFor(() => expect(generation().active).toBeNull());

function chat(text: string, conversationId: string | null = null) {
  return generation().send({ conversationId, text, mode: "chat" });
}

// --- Sending ---
describe("sending a message", () => {
  it("creates the conversation, streams the reply, and saves it once complete", async () => {
    fetchMock.mockResolvedValueOnce(replyOf("Hello", " there"));
    const id = chat("  Plan a picnic for six  ");

    expect(conversations()[0]).toMatchObject({
      id,
      title: "Plan a picnic for six",
    });
    await settled();

    const [user, reply] = conversations()[0]!.messages;
    expect(user).toMatchObject({
      role: "user",
      content: "Plan a picnic for six",
      mode: "chat",
    });
    expect(reply).toMatchObject({
      role: "assistant",
      content: "Hello there",
      model: config.chat.defaultModel,
    });
    expect(fetchMock.mock.calls[0]![0]).toBe("/api/chat");
  });

  it("sends the persona first, the chosen model, and the temperature", async () => {
    useSettings.setState({
      personaId: "teacher",
      chatModel: config.chat.models[1]!.id,
      temperature: 0.3,
    });
    fetchMock.mockResolvedValueOnce(replyOf("Ok"));
    chat("Explain recursion");
    await settled();

    const body = sentBody();
    expect(body.messages[0]).toEqual({
      role: "system",
      content: BUILT_IN_PERSONAS.find((persona) => persona.id === "teacher")!
        .instruction,
    });
    expect(body.messages.at(-1)).toEqual({
      role: "user",
      content: "Explain recursion",
    });
    expect(body).toMatchObject({
      model: config.chat.models[1]!.id,
      temperature: 0.3,
    });
  });

  it("falls back to the server's default when the saved model is no longer offered", async () => {
    useSettings.setState({ chatModel: "@cf/retired/model" });
    fetchMock.mockResolvedValueOnce(replyOf("Ok"));
    chat("Hi");
    await settled();
    expect(sentBody().model).toBe(config.chat.defaultModel);
  });

  it("ignores blank messages and a second send while a reply is written", async () => {
    expect(chat("   ")).toBeNull();
    const held = deferred<Response>();
    fetchMock.mockReturnValueOnce(held.promise);
    const id = chat("First");
    expect(chat("Second", id)).toBeNull();
    held.resolve(replyOf("Done"));
    await settled();
    expect(conversations()[0]!.messages).toHaveLength(2);
  });
});

// --- Stopping and failing ---
describe("stopping and failing", () => {
  it("keeps the text written so far when stopped, marked as stopped", async () => {
    let signal: AbortSignal | undefined;
    fetchMock.mockImplementationOnce(async (_url, init) => {
      signal = init?.signal ?? undefined;
      const encoder = new TextEncoder();
      return new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(
              encoder.encode(
                'data: {"type":"start","model":"m"}\n\ndata: {"type":"delta","text":"Partial answer"}\n\n',
              ),
            );
          },
        }),
        { headers: { "Content-Type": "text/event-stream" } },
      );
    });
    chat("Write a long essay");
    await vi.waitFor(() =>
      expect(generation().active?.text).toBe("Partial answer"),
    );

    generation().stop();

    expect(signal?.aborted).toBe(true);
    expect(conversations()[0]!.messages.at(-1)).toMatchObject({
      content: "Partial answer",
      ending: "stopped",
    });
    expect(generation().failure).toBeNull();
  });

  it("shows the server's message and retries without repeating the user's message", async () => {
    fetchMock
      .mockResolvedValueOnce(
        errorResponse(429, "provider_busy", "The AI provider is busy."),
      )
      .mockResolvedValueOnce(replyOf("Recovered"));
    chat("Hello");
    await vi.waitFor(() =>
      expect(generation().failure?.message).toBe("The AI provider is busy."),
    );

    generation().retry();
    await settled();

    const messages = conversations()[0]!.messages;
    expect(messages.map((message) => message.role)).toEqual([
      "user",
      "assistant",
    ]);
    expect(
      sentBody(1).messages.filter((message) => message.role === "user"),
    ).toHaveLength(1);
    expect(generation().failure).toBeNull();
  });

  it("treats an error event mid-reply as a failure and saves nothing", async () => {
    fetchMock.mockResolvedValueOnce(
      sseResponse([
        { type: "start", model: "m" },
        { type: "delta", text: "Half" },
        {
          type: "error",
          code: "provider_error",
          message: "The provider stopped.",
        },
      ]),
    );
    chat("Hello");
    await settled();
    expect(generation().failure?.message).toBe("The provider stopped.");
    expect(conversations()[0]!.messages).toHaveLength(1);
  });

  it("explains a network failure in plain words", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    chat("Hello");
    await settled();
    expect(generation().failure?.message).toMatch(
      /can't reach the PinLoft server/i,
    );
  });

  it("drops a reply whose conversation was deleted while it was written", async () => {
    const held = deferred<Response>();
    fetchMock.mockReturnValueOnce(held.promise);
    const id = chat("Hello")!;
    useConversations.getState().remove(id);
    held.resolve(replyOf("Too late"));
    await settled();
    expect(conversations()).toEqual([]);
  });
});

// --- Regenerating and images ---
describe("regenerating and images", () => {
  it("replaces the last reply with a new one", async () => {
    fetchMock
      .mockResolvedValueOnce(replyOf("First try"))
      .mockResolvedValueOnce(replyOf("Second try"));
    const id = chat("Name a color")!;
    await settled();

    generation().regenerate(id);
    await settled();

    const messages = conversations()[0]!.messages;
    expect(messages.map((message) => message.content)).toEqual([
      "Name a color",
      "Second try",
    ]);
  });

  it("stores a generated picture and saves a message that points to it", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" }),
        {
          headers: {
            "Content-Type": "image/jpeg",
            "X-Model": "@cf/black-forest-labs/flux-1-schnell",
          },
        },
      ),
    );
    generation().send({
      conversationId: null,
      text: "A lighthouse at dawn",
      mode: "image",
    });
    await settled();

    const reply = conversations()[0]!.messages.at(-1)!;
    expect(reply).toMatchObject({
      mode: "image",
      model: "@cf/black-forest-labs/flux-1-schnell",
    });
    expect(savedImages.get(reply.image!.id)?.type).toBe("image/jpeg");
    // A new picture goes straight onto the wall.
    expect(conversations()[0]!.pins).toMatchObject([
      { kind: "image", messageId: reply.id },
    ]);
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]?.body))).toEqual({
      prompt: "A lighthouse at dawn",
      model: config.image.defaultModel,
    });
  });

  it("deletes a conversation's pictures with it", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], {
          type: "image/png",
        }),
      ),
    );
    const id = generation().send({
      conversationId: null,
      text: "A fox",
      mode: "image",
    })!;
    await settled();
    expect(savedImages.size).toBe(1);

    useConversations.getState().remove(id);
    await vi.waitFor(() => expect(savedImages.size).toBe(0));
  });
});

// --- Context ---
describe("context sent to the model", () => {
  const message = (
    role: Message["role"],
    content: string,
    mode: Message["mode"] = "chat",
  ): Message => ({
    id: crypto.randomUUID(),
    role,
    content,
    mode,
    createdAt: new Date().toISOString(),
  });

  it("leaves out image turns and starts with the user", () => {
    const context = buildContext("Be kind.", [
      message("user", "Draw a cat", "image"),
      message("assistant", "", "image"),
      message("user", "Now tell me about cats"),
    ]);
    expect(context).toEqual([
      { role: "system", content: "Be kind." },
      { role: "user", content: "Now tell me about cats" },
    ]);
  });

  it("keeps the newest messages within the shared character limit", () => {
    const long = "x".repeat(9_000);
    const history = [
      message("user", `old ${long}`),
      message("assistant", `older reply ${long}`),
      message("user", `recent ${long}`),
      message("assistant", "short reply"),
      message("user", "latest question"),
    ];
    const context = buildContext("Be brief.", history);
    const chars = context.reduce((sum, item) => sum + item.content.length, 0);

    expect(chars).toBeLessThanOrEqual(MAX_CONTEXT_CHARS);
    expect(context.at(-1)).toEqual({
      role: "user",
      content: "latest question",
    });
    expect(context[1]?.role).toBe("user");
    expect(context.some((item) => item.content.startsWith("old"))).toBe(false);
  });
});

// --- The wall ---
describe("the wall", () => {
  async function conversationWithReply() {
    fetchMock.mockResolvedValueOnce(replyOf("Use REST."));
    const id = chat("REST or GraphQL?")!;
    await settled();
    const conversation = conversations().find((item) => item.id === id)!;
    return { id, replyId: conversation.messages[1]!.id };
  }

  it("pins a whole reply once and unpins it", async () => {
    const { id, replyId } = await conversationWithReply();
    const store = useConversations.getState();
    const first = store.pin(id, { kind: "reply", messageId: replyId });
    const again = store.pin(id, { kind: "reply", messageId: replyId });
    expect(again?.id).toBe(first?.id);
    expect(conversations()[0]!.pins).toHaveLength(1);

    store.unpin(id, first!.id);
    expect(conversations()[0]!.pins).toEqual([]);
  });

  it("keeps each selected passage, cut at a word when it is long", async () => {
    const { id, replyId } = await conversationWithReply();
    const store = useConversations.getState();
    store.pin(id, {
      kind: "passage",
      messageId: replyId,
      text: "  Use   REST. ",
    });
    store.pin(id, {
      kind: "passage",
      messageId: replyId,
      text: "word ".repeat(200),
    });
    expect(
      store.pin(id, { kind: "passage", messageId: replyId, text: " " }),
    ).toBeUndefined();

    const [short, long] = conversations()[0]!.pins;
    expect(short!.text).toBe("Use REST.");
    expect(long!.text!.length).toBeLessThanOrEqual(MAX_PASSAGE_CHARS + 3);
    expect(long!.text).toMatch(/word\.\.\.$/);
  });

  it("refuses a pin for a message that is not in the conversation", async () => {
    const { id } = await conversationWithReply();
    expect(
      useConversations.getState().pin(id, { kind: "reply", messageId: "gone" }),
    ).toBeUndefined();
  });

  it("takes a reply's pins away when the reply is regenerated", async () => {
    const { id, replyId } = await conversationWithReply();
    useConversations.getState().pin(id, { kind: "reply", messageId: replyId });

    fetchMock.mockResolvedValueOnce(replyOf("Use GraphQL."));
    generation().regenerate(id);
    await settled();
    expect(conversations()[0]!.pins).toEqual([]);
  });

  it("loads conversations saved before the wall existed, with an empty wall", () => {
    const saved = {
      id: "c1",
      title: "Older",
      personaId: "balanced",
      createdAt: "2026-12-01T10:00:00.000Z",
      updatedAt: "2026-12-01T10:00:00.000Z",
      messages: [],
    };
    expect(conversationSchema.parse(saved).pins).toEqual([]);
  });
});
