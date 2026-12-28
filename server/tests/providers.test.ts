/**
 * PinLoft: provider tests.
 *
 * Each adapter against a fake fetch that answers the way the real API does: the OpenAI-compatible
 * stream and its JSON fallback, Cloudflare's base64 image envelope, Hugging Face's error classes,
 * and the mock provider. Also the server configuration that chooses between them.
 */

import { describe, expect, it, vi } from "vitest";
import { loadConfig } from "../src/config.ts";
import { ProviderError } from "../src/errors.ts";
import { createCloudflareProvider } from "../src/providers/cloudflare.ts";
import { createHuggingFaceProvider } from "../src/providers/huggingface.ts";
import { createMockProvider } from "../src/providers/mock.ts";
import { createOpenAiCompatibleChat } from "../src/providers/openai-compatible.ts";
import type { ChatChunk, ChatInput } from "../src/providers/types.ts";

// --- Helpers ---
const input: ChatInput = {
  model: "model/a",
  messages: [{ role: "user", content: "Hi" }],
  temperature: 0.5,
  maxTokens: 100,
  signal: new AbortController().signal,
};

const sse = (...events: unknown[]) =>
  events
    .map(
      (event) =>
        `data: ${typeof event === "string" ? event : JSON.stringify(event)}\n\n`,
    )
    .join("");

function respond(
  body: ConstructorParameters<typeof Response>[0],
  init: ResponseInit = {},
) {
  return vi.fn(
    async (..._args: Parameters<typeof fetch>) => new Response(body, init),
  );
}

async function all(stream: AsyncIterable<ChatChunk>) {
  const out: ChatChunk[] = [];
  for await (const chunk of stream) out.push(chunk);
  return out;
}

// --- OpenAI-compatible chat ---
describe("OpenAI-compatible chat", () => {
  it("streams content deltas, skips reasoning, and reports a length stop", async () => {
    const fetch = respond(
      sse(
        { choices: [{ delta: { role: "assistant" } }] },
        { choices: [{ delta: { reasoning_content: "thinking..." } }] },
        { choices: [{ delta: { content: "Hel" } }] },
        { choices: [{ delta: { content: "lo" }, finish_reason: "length" }] },
        "[DONE]",
      ),
      { headers: { "content-type": "text/event-stream" } },
    );
    const chat = createOpenAiCompatibleChat({
      baseUrl: "https://api.test/v1",
      apiKey: "k",
      fetch,
    });

    expect(await all(await chat(input))).toEqual([
      { type: "text", text: "Hel" },
      { type: "text", text: "lo" },
      { type: "finish", reason: "length" },
    ]);
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe("https://api.test/v1/chat/completions");
    expect(JSON.parse(String(init?.body))).toMatchObject({
      model: "model/a",
      stream: true,
      max_tokens: 100,
    });
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer k");
  });

  it("accepts a single JSON reply instead of a stream", async () => {
    const fetch = respond(
      JSON.stringify({
        choices: [
          { message: { content: "Whole reply" }, finish_reason: "stop" },
        ],
      }),
      {
        headers: { "content-type": "application/json" },
      },
    );
    const chat = createOpenAiCompatibleChat({
      baseUrl: "https://api.test/v1",
      apiKey: "k",
      fetch,
    });
    expect(await all(await chat(input))).toEqual([
      { type: "text", text: "Whole reply" },
      { type: "finish", reason: "stop" },
    ]);
  });

  it("rejects with the provider's status before streaming", async () => {
    const chat = createOpenAiCompatibleChat({
      baseUrl: "https://api.test/v1",
      apiKey: "k",
      fetch: respond('{"error":"Invalid token"}', { status: 401 }),
    });
    await expect(chat(input)).rejects.toMatchObject({
      name: "ProviderError",
      status: 401,
    });
  });

  it("fails when the provider reports an error inside the stream", async () => {
    const chat = createOpenAiCompatibleChat({
      baseUrl: "https://api.test/v1",
      apiKey: "k",
      fetch: respond(
        sse(
          { choices: [{ delta: { content: "Hi" } }] },
          { error: { message: "overloaded" } },
        ),
      ),
    });
    await expect(all(await chat(input))).rejects.toBeInstanceOf(ProviderError);
  });
});

// --- Cloudflare ---
describe("Cloudflare Workers AI", () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0, 1]).toString("base64");

  it("decodes the base64 image from the result envelope", async () => {
    const fetch = respond(
      JSON.stringify({ success: true, result: { image: jpeg }, errors: [] }),
    );
    const provider = createCloudflareProvider({
      accountId: "acct 1",
      apiToken: "t",
      fetch,
    });
    const image = await provider.generateImage({
      model: "@cf/black-forest-labs/flux-1-schnell",
      prompt: "A fox",
      signal: new AbortController().signal,
    });

    expect(image.mimeType).toBe("image/jpeg");
    expect(image.bytes.slice(0, 3)).toEqual(new Uint8Array([0xff, 0xd8, 0xff]));
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe(
      "https://api.cloudflare.com/client/v4/accounts/acct%201/ai/run/@cf/black-forest-labs/flux-1-schnell",
    );
    expect(JSON.parse(String(init?.body))).toEqual({
      prompt: "A fox",
      steps: 4,
    });
  });

  it("sends chat to the account's OpenAI-compatible endpoint", async () => {
    const fetch = respond(
      sse({ choices: [{ delta: { content: "Hi" } }] }, "[DONE]"),
    );
    const provider = createCloudflareProvider({
      accountId: "acct",
      apiToken: "t",
      fetch,
    });
    await all(await provider.streamChat(input));
    expect(fetch.mock.calls[0]![0]).toBe(
      "https://api.cloudflare.com/client/v4/accounts/acct/ai/v1/chat/completions",
    );
  });

  it("rejects an envelope without an image, or bytes that are not an image", async () => {
    const signal = new AbortController().signal;
    for (const body of [
      { success: false, errors: [{ message: "quota" }] },
      {
        success: true,
        result: { image: Buffer.from("<script>").toString("base64") },
      },
    ]) {
      const provider = createCloudflareProvider({
        accountId: "a",
        apiToken: "t",
        fetch: respond(JSON.stringify(body)),
      });
      await expect(
        provider.generateImage({ model: "m", prompt: "p", signal }),
      ).rejects.toBeInstanceOf(ProviderError);
    }
  });
});

// --- Hugging Face ---
describe("Hugging Face", () => {
  it("returns the image from the inference client", async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);
    // The client first asks the Hub which partner serves the model, then calls that partner.
    const fetch = vi.fn(async (url: string | URL | Request) =>
      String(url).includes("expand[]=inferenceProviderMapping")
        ? Response.json({
            inferenceProviderMapping: {
              "hf-inference": {
                status: "live",
                providerId: "black-forest-labs/FLUX.1-schnell",
                task: "text-to-image",
              },
            },
          })
        : new Response(png, { headers: { "content-type": "image/png" } }),
    );
    const provider = createHuggingFaceProvider({
      token: "hf_test",
      imageProvider: "hf-inference",
      fetch,
    });
    const image = await provider.generateImage({
      model: "black-forest-labs/FLUX.1-schnell",
      prompt: "A fox",
      signal: new AbortController().signal,
    });
    expect(image.mimeType).toBe("image/png");
  });

  it("turns a provider's payment error into a ProviderError with its status", async () => {
    const fetch = vi.fn(async () =>
      Response.json(
        { error: "You have exceeded your monthly included credits" },
        { status: 402 },
      ),
    );
    const provider = createHuggingFaceProvider({
      token: "hf_test",
      imageProvider: "hf-inference",
      fetch,
    });
    await expect(
      provider.generateImage({
        model: "black-forest-labs/FLUX.1-schnell",
        prompt: "A fox",
        signal: new AbortController().signal,
      }),
    ).rejects.toMatchObject({ name: "ProviderError", status: 402 });
  });
});

// --- Mock ---
describe("mock provider", () => {
  it("streams a reply whose pieces join into the full text, and stops when aborted", async () => {
    const provider = createMockProvider({ delayMs: 0 });
    const pieces = await all(await provider.streamChat(input));
    const text = pieces
      .flatMap((piece) => (piece.type === "text" ? [piece.text] : []))
      .join("");
    expect(text).toContain("**Mock provider.** No AI model wrote this reply");
    expect(pieces.at(-1)).toEqual({ type: "finish", reason: "stop" });

    const stop = new AbortController();
    stop.abort();
    await expect(
      all(await provider.streamChat({ ...input, signal: stop.signal })),
    ).rejects.toThrow();
  });

  it("draws the same SVG for the same prompt", async () => {
    const provider = createMockProvider();
    const signal = new AbortController().signal;
    const a = await provider.generateImage({
      model: "m",
      prompt: "Sea",
      signal,
    });
    const b = await provider.generateImage({
      model: "m",
      prompt: "Sea",
      signal,
    });
    expect(a.mimeType).toBe("image/svg+xml");
    expect(a.bytes).toEqual(b.bytes);
  });
});

// --- Configuration ---
describe("server configuration", () => {
  it("names every missing key for the chosen provider", () => {
    expect(() => loadConfig({ AI_PROVIDER: "cloudflare" })).toThrow(
      /CLOUDFLARE_ACCOUNT_ID[\s\S]*CLOUDFLARE_API_TOKEN/,
    );
    expect(() => loadConfig({ AI_PROVIDER: "huggingface" })).toThrow(
      /HF_TOKEN/,
    );
  });

  it("allows local origins in development only, and labels models from the environment", () => {
    expect(loadConfig({}).clientOrigins).toContain("http://localhost:5173");
    expect(loadConfig({ NODE_ENV: "production" }).clientOrigins).toEqual([]);

    const config = loadConfig({
      AI_PROVIDER: "cloudflare",
      CLOUDFLARE_ACCOUNT_ID: "a",
      CLOUDFLARE_API_TOKEN: "t",
      CHAT_MODELS: "@cf/meta/llama-3.3-70b-instruct-fp8-fast, @cf/new/model-x",
    });
    expect(config.chatModels).toEqual([
      {
        id: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        label: "Llama 3.3 70B",
      },
      { id: "@cf/new/model-x", label: "model-x" },
    ]);
  });
});
