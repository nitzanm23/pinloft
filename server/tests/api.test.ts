/**
 * PinLoft: API tests.
 *
 * The real Express app with a fake provider: the contract of every endpoint, streaming and
 * cancellation, error translation, CORS, and the usage limits. No test reaches an AI provider.
 */

import { describe, expect, it, vi } from "vitest";
import { apiErrorSchema, configResponseSchema } from "@pinloft/shared";
import { ProviderError } from "../src/errors.ts";
import type { AiProvider } from "../src/providers/types.ts";
import {
  chunks,
  hello,
  post,
  readEvents,
  startApp,
  testConfig,
} from "./helpers.ts";

// --- Fake provider ---
function fakeProvider(overrides: Partial<AiProvider> = {}): AiProvider {
  return {
    streamChat: vi.fn(async () =>
      chunks(
        { type: "text", text: "Hi " },
        { type: "text", text: "there" },
        { type: "finish", reason: "stop" },
      ),
    ),
    generateImage: vi.fn(async () => ({
      bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]),
      mimeType: "image/jpeg",
    })),
    ...overrides,
  };
}

async function errorOf(response: Response) {
  return apiErrorSchema.parse(await response.json()).error;
}

// --- System ---
describe("system endpoints", () => {
  it("reports health and a configuration that matches the shared schema", async () => {
    const api = await startApp(
      fakeProvider(),
      testConfig({
        AI_PROVIDER: "cloudflare",
        CLOUDFLARE_ACCOUNT_ID: "acct",
        CLOUDFLARE_API_TOKEN: "secret-token",
      }),
    );
    expect(await (await fetch(`${api}/health`)).json()).toEqual({
      status: "ok",
    });

    const response = await fetch(`${api}/config`);
    const text = await response.text();
    const config = configResponseSchema.parse(JSON.parse(text));
    expect(config.provider.id).toBe("cloudflare");
    expect(config.chat.models.map((model) => model.id)).toContain(
      config.chat.defaultModel,
    );
    expect(text).not.toContain("secret-token");
    expect(text).not.toContain("acct");
  });

  it("answers unknown paths, broken JSON, and oversized bodies with JSON errors", async () => {
    const api = await startApp(fakeProvider());
    const missing = await fetch(`${api}/nothing-here`);
    expect(missing.status).toBe(404);
    expect((await errorOf(missing)).code).toBe("not_found");

    const broken = await fetch(`${api}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{broken",
    });
    expect(broken.status).toBe(400);
    expect((await errorOf(broken)).code).toBe("invalid_request");

    const huge = await post(`${api}/chat`, {
      messages: [{ role: "user", content: "x".repeat(200_000) }],
    });
    expect(huge.status).toBe(413);
  });
});

// --- Chat ---
describe("POST /api/chat", () => {
  it("streams start, deltas, and done, and passes the default model and temperature", async () => {
    const provider = fakeProvider();
    const api = await startApp(provider);
    const response = await post(`${api}/chat`, hello);

    expect(response.headers.get("content-type")).toContain("text/event-stream");
    expect(await readEvents(response)).toEqual([
      { type: "start", model: "mock/echo" },
      { type: "delta", text: "Hi " },
      { type: "delta", text: "there" },
      { type: "done", finishReason: "stop" },
    ]);
    expect(provider.streamChat).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "mock/echo",
        temperature: 0.7,
        messages: hello.messages,
      }),
    );
  });

  it("rejects invalid conversations and unknown models before calling the provider", async () => {
    const provider = fakeProvider();
    const api = await startApp(provider);
    for (const body of [
      {},
      { messages: [{ role: "admin", content: "hi" }] },
      { ...hello, model: "someone/else" },
      { ...hello, max_tokens: 100_000 },
    ]) {
      const response = await post(`${api}/chat`, body);
      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("invalid_request");
    }
    expect(provider.streamChat).not.toHaveBeenCalled();
  });

  it.each([
    [401, 503, "provider_auth"],
    [402, 503, "provider_quota"],
    [429, 429, "provider_busy"],
    [404, 502, "model_unavailable"],
    [500, 502, "provider_error"],
  ])(
    "turns a provider %i into %i %s without leaking details",
    async (upstream, status, code) => {
      const api = await startApp(
        fakeProvider({
          streamChat: vi.fn(async () => {
            throw new ProviderError(
              upstream,
              "upstream said: token abc is invalid",
            );
          }),
        }),
      );
      const response = await post(`${api}/chat`, hello);
      expect(response.status).toBe(status);
      const error = await errorOf(response);
      expect(error.code).toBe(code);
      expect(error.message).not.toContain("abc");
    },
  );

  it("ends with an error event when the provider fails mid-reply", async () => {
    async function* failing() {
      yield { type: "text" as const, text: "Partial" };
      throw new ProviderError(500, "stream broke");
    }
    const api = await startApp(
      fakeProvider({ streamChat: vi.fn(async () => failing()) }),
    );
    const events = await readEvents(await post(`${api}/chat`, hello));
    expect(events.map((event) => event.type)).toEqual([
      "start",
      "delta",
      "error",
    ]);
    expect(events.at(-1)).toMatchObject({ code: "provider_error" });
  });

  it("aborts the provider call when the browser stops reading", async () => {
    let providerSignal: AbortSignal | undefined;
    async function* endless(signal: AbortSignal) {
      while (!signal.aborted) {
        yield { type: "text" as const, text: "more " };
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
    }
    const api = await startApp(
      fakeProvider({
        streamChat: vi.fn(async ({ signal }) => {
          providerSignal = signal;
          return endless(signal);
        }),
      }),
    );
    const browser = new AbortController();
    const response = await post(`${api}/chat`, hello, {
      signal: browser.signal,
    });
    const reader = response.body!.getReader();
    await reader.read();
    browser.abort();

    await vi.waitFor(() => expect(providerSignal?.aborted).toBe(true));
  });
});

// --- Images ---
describe("POST /api/images", () => {
  it("returns the image bytes with their type and the model that drew them", async () => {
    const provider = fakeProvider();
    const api = await startApp(provider);
    const response = await post(`${api}/images`, {
      prompt: "  A lighthouse at dawn  ",
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/jpeg");
    expect(response.headers.get("x-model")).toBe("mock/pattern");
    expect(new Uint8Array(await response.arrayBuffer()).slice(0, 3)).toEqual(
      new Uint8Array([0xff, 0xd8, 0xff]),
    );
    expect(provider.generateImage).toHaveBeenCalledWith(
      expect.objectContaining({
        prompt: "A lighthouse at dawn",
        model: "mock/pattern",
      }),
    );
  });

  it("explains a spent provider allowance", async () => {
    const api = await startApp(
      fakeProvider({
        generateImage: vi.fn(async () => {
          throw new ProviderError(402, "payment required");
        }),
      }),
    );
    const response = await post(`${api}/images`, { prompt: "A fox" });
    expect(response.status).toBe(503);
    expect((await errorOf(response)).code).toBe("provider_quota");
  });
});

// --- Limits and CORS ---
describe("limits and CORS", () => {
  it("caps the whole server per UTC day and resets the next day", async () => {
    let now = new Date("2026-12-07T23:59:00Z");
    const provider = fakeProvider();
    const api = await startApp(
      provider,
      testConfig({ DAILY_IMAGE_LIMIT: "1" }),
      () => now,
    );

    expect((await post(`${api}/images`, { prompt: "One" })).status).toBe(200);
    const second = await post(`${api}/images`, { prompt: "Two" });
    expect(second.status).toBe(429);
    expect((await errorOf(second)).code).toBe("daily_limit");

    now = new Date("2026-12-08T00:01:00Z");
    expect((await post(`${api}/images`, { prompt: "Three" })).status).toBe(200);
    expect(provider.generateImage).toHaveBeenCalledTimes(2);
  });

  it("limits images per address per minute", async () => {
    const api = await startApp(fakeProvider());
    const statuses = [];
    for (let i = 0; i < 7; i++)
      statuses.push(
        (await post(`${api}/images`, { prompt: `Fox ${i}` })).status,
      );
    expect(statuses.slice(0, 6).every((status) => status === 200)).toBe(true);
    expect(statuses[6]).toBe(429);
  });

  it("allows only the configured browser origins", async () => {
    const api = await startApp(
      fakeProvider(),
      testConfig({ CLIENT_ORIGIN: "https://nitzanm23.github.io" }),
    );
    const allowed = await fetch(`${api}/config`, {
      headers: { Origin: "https://nitzanm23.github.io" },
    });
    expect(allowed.headers.get("access-control-allow-origin")).toBe(
      "https://nitzanm23.github.io",
    );

    const other = await fetch(`${api}/config`, {
      headers: { Origin: "https://evil.example" },
    });
    expect(other.headers.get("access-control-allow-origin")).toBeNull();
  });
});
