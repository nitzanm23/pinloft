/**
 * PinLoft: data tests.
 *
 * Saved data is checked when it loads, a full storage is reported instead of crashing, the API
 * client turns every failure into a readable error, the server connection waits for a sleeping
 * host, and exports and the sidebar's groups come out right.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, fetchConfig, streamChat } from "../src/lib/api.ts";
import { toMarkdown } from "../src/lib/export.ts";
import { groupByDate } from "../src/components/layout/Sidebar.tsx";
import { titleFrom, useConversations } from "../src/state/conversations.ts";
import type { Conversation } from "../src/state/model.ts";
import { timing, useServer } from "../src/state/server.ts";
import { useSettings } from "../src/state/settings.ts";
import { useStorageStatus, validatedStorage } from "../src/state/storage.ts";
import { z } from "zod";
import { config, errorResponse, replyOf } from "./helpers.ts";

afterEach(() => vi.useRealTimers());

// --- Saved data ---
describe("saved data", () => {
  const storage = validatedStorage(z.object({ count: z.number() }));

  it("loads valid data and resets anything else", () => {
    localStorage.setItem(
      "valid",
      JSON.stringify({ state: { count: 2 }, version: 1 }),
    );
    localStorage.setItem(
      "wrong-shape",
      JSON.stringify({ state: { count: "two" }, version: 1 }),
    );
    localStorage.setItem("not-json", "{oops");
    vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(storage.getItem("valid")).toEqual({
      state: { count: 2 },
      version: 1,
    });
    expect(storage.getItem("wrong-shape")).toBeNull();
    expect(storage.getItem("not-json")).toBeNull();
  });

  it("reports a full storage instead of throwing, and clears the warning after a good save", () => {
    const setItem = vi
      .spyOn(localStorage, "setItem")
      .mockImplementationOnce(() => {
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      });
    storage.setItem("x", { state: { count: 1 }, version: 1 });
    expect(useStorageStatus.getState().failed).toBe(true);

    setItem.mockRestore();
    storage.setItem("x", { state: { count: 1 }, version: 1 });
    expect(useStorageStatus.getState().failed).toBe(false);
  });

  it("starts fresh when saved conversations do not match the model", async () => {
    localStorage.setItem(
      "pinloft:conversations:v1",
      JSON.stringify({ state: { conversations: [{ id: 1 }] }, version: 1 }),
    );
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await useConversations.persist.rehydrate();
    expect(useConversations.getState().conversations).toEqual([]);
  });

  it("saves settings under their versioned key", () => {
    useSettings.getState().setTheme("dark");
    const saved = JSON.parse(localStorage.getItem("pinloft:settings:v1")!);
    expect(saved).toMatchObject({ version: 1, state: { theme: "dark" } });
  });
});

// --- API client ---
describe("API client", () => {
  it("uses the server's error code and message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        errorResponse(429, "daily_limit", "Today's demo limit is reached."),
      ),
    );
    const failure = streamChat(
      { messages: [{ role: "user", content: "Hi" }] },
      new AbortController().signal,
    ).next();
    await expect(failure).rejects.toMatchObject({
      code: "daily_limit",
      status: 429,
      message: "Today's demo limit is reached.",
    });
  });

  it("rejects a configuration or stream event that breaks the contract", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ provider: "x" })),
    );
    await expect(fetchConfig()).rejects.toMatchObject({
      code: "invalid_response",
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response('data: {"type":"surprise"}\n\n')),
    );
    const stream = streamChat(
      { messages: [{ role: "user", content: "Hi" }] },
      new AbortController().signal,
    );
    await expect(stream.next()).rejects.toBeInstanceOf(ApiError);
  });

  it("streams events in order", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => replyOf("A", "B")),
    );
    const types = [];
    for await (const event of streamChat(
      { messages: [{ role: "user", content: "Hi" }] },
      new AbortController().signal,
    ))
      types.push(event.type);
    expect(types).toEqual(["start", "delta", "delta", "done"]);
  });
});

// --- Server connection ---
describe("server connection", () => {
  it("says the server is waking while a sleeping host starts, then connects", async () => {
    vi.useFakeTimers();
    let wake!: () => void;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.endsWith("/health")
          ? new Promise<Response>(
              (resolve) =>
                (wake = () => resolve(Response.json({ status: "ok" }))),
            )
          : Response.json(config),
      ),
    );
    const connecting = useServer.getState().connect();
    expect(useServer.getState().status).toBe("connecting");

    await vi.advanceTimersByTimeAsync(timing.wakingAfter + 10);
    expect(useServer.getState().status).toBe("waking");

    wake();
    await connecting;
    expect(useServer.getState()).toMatchObject({ status: "online", config });
  });

  it("retries a host that is not up yet, and gives up after the full wait", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    vi.stubGlobal("fetch", fetchMock);
    const connecting = useServer.getState().connect();
    await vi.advanceTimersByTimeAsync(timing.giveUpAfter + timing.retryEvery);
    await connecting;

    expect(useServer.getState().status).toBe("offline");
    expect(fetchMock.mock.calls.length).toBeGreaterThan(10);
  });
});

// --- Export and lists ---
describe("export and lists", () => {
  const conversation: Conversation = {
    id: "c1",
    title: "Weekend plans",
    personaId: "balanced",
    createdAt: "2026-12-07T10:00:00.000Z",
    updatedAt: "2026-12-07T10:05:00.000Z",
    pins: [],
    messages: [
      {
        id: "1",
        role: "user",
        content: "Ideas for Saturday?",
        mode: "chat",
        createdAt: "2026-12-07T10:00:00.000Z",
      },
      {
        id: "2",
        role: "assistant",
        content: "- A hike\n- A museum",
        mode: "chat",
        createdAt: "2026-12-07T10:01:00.000Z",
      },
      {
        id: "3",
        role: "user",
        content: "A forest trail at sunrise",
        mode: "image",
        createdAt: "2026-12-07T10:02:00.000Z",
      },
      {
        id: "4",
        role: "assistant",
        content: "",
        mode: "image",
        image: { id: "img", mimeType: "image/jpeg" },
        createdAt: "2026-12-07T10:03:00.000Z",
      },
    ],
  };

  it("exports a conversation as readable Markdown", () => {
    const markdown = toMarkdown(conversation, "Balanced");
    expect(markdown).toContain("# Weekend plans");
    expect(markdown).toContain("## You\n\nIdeas for Saturday?");
    expect(markdown).toContain("- A hike\n- A museum");
    expect(markdown).toContain(
      '_[Image generated from: "A forest trail at sunrise"]_',
    );
  });

  it("titles a conversation from its first line, cut at a word", () => {
    expect(titleFrom("Short question")).toBe("Short question");
    expect(titleFrom("Line one\nLine two")).toBe("Line one");
    const long = titleFrom(
      "Please help me design the database schema for a library system with members and loans",
    );
    expect(long.length).toBeLessThanOrEqual(63);
    expect(long.endsWith("...")).toBe(true);
    expect(long).not.toMatch(/\s\.\.\.$/);
  });

  it("groups conversations by when they were last used", () => {
    const now = new Date(2026, 11, 7, 15, 0);
    const at = (days: number) => ({
      ...conversation,
      id: String(days),
      updatedAt: new Date(2026, 11, 7 - days, 9).toISOString(),
    });
    const groups = groupByDate([at(0), at(3), at(30)], now);
    expect(
      groups.map((group) => [group.label, group.items.map((item) => item.id)]),
    ).toEqual([
      ["Today", ["0"]],
      ["Previous 7 days", ["3"]],
      ["Earlier", ["30"]],
    ]);
  });
});
