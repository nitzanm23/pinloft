/**
 * PinLoft: server test helpers.
 *
 * Starts the real app on a free port with a fake provider, and reads its event streams.
 */

import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { afterEach } from "vitest";
import {
  readSseData,
  streamEventSchema,
  type StreamEvent,
} from "@pinloft/shared";
import { createApp } from "../src/app.ts";
import { loadConfig, type Config } from "../src/config.ts";
import type { AiProvider, ChatChunk } from "../src/providers/types.ts";

const servers: Array<{ close: () => void }> = [];
afterEach(() => {
  for (const server of servers.splice(0)) server.close();
});

/** A test configuration: the mock provider's models, test mode, and any overrides. */
export function testConfig(
  env: Record<string, string> = {},
  overrides: Partial<Config> = {},
) {
  return { ...loadConfig({ NODE_ENV: "test", ...env }), ...overrides };
}

/** Starts the app and returns its base URL. */
export async function startApp(
  provider: AiProvider,
  config: Config = testConfig(),
  now?: () => Date,
): Promise<string> {
  const server = createApp({ config, provider, now }).listen(0, "127.0.0.1");
  await once(server, "listening");
  servers.push({ close: () => server.close() });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
}

/** Sends a JSON POST. */
export function post(url: string, body: unknown, init: RequestInit = {}) {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    ...init,
  });
}

/** Reads every event of a streamed reply, validated against the shared schema. */
export async function readEvents(response: Response): Promise<StreamEvent[]> {
  const events: StreamEvent[] = [];
  for await (const data of readSseData(response.body!))
    events.push(streamEventSchema.parse(JSON.parse(data)));
  return events;
}

/** A provider stream that yields the given chunks. */
export async function* chunks(
  ...items: ChatChunk[]
): AsyncGenerator<ChatChunk> {
  for (const item of items) yield item;
}

/** A conversation the schema accepts. */
export const hello = { messages: [{ role: "user", content: "Hello" }] };
