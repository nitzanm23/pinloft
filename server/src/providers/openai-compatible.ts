/**
 * PinLoft: OpenAI-compatible chat client.
 *
 * Cloudflare Workers AI and the Hugging Face router both offer the OpenAI Chat Completions API, so
 * one small client streams replies from either: it posts with stream: true and reads the
 * Server-Sent Events that come back. A provider that answers with a single JSON reply instead of a
 * stream is handled too.
 */

import { readSseData } from "@pinloft/shared";
import { ProviderError } from "../errors.ts";
import type { ChatChunk, ChatInput } from "./types.ts";

export interface OpenAiCompatibleOptions {
  /** The API base, without /chat/completions. */
  baseUrl: string;
  apiKey: string;
  fetch?: typeof fetch;
}

/** The parts of a completion chunk this client reads. Providers add more fields. */
interface CompletionChunk {
  choices?: Array<{
    delta?: { content?: string | null };
    message?: { content?: string | null };
    finish_reason?: string | null;
  }>;
  /** Workers AI's own streaming format, accepted in case a model answers in it. */
  response?: string;
  error?: unknown;
}

/**
 * Creates a function that starts a streamed chat completion.
 */
export function createOpenAiCompatibleChat(options: OpenAiCompatibleOptions) {
  const request = options.fetch ?? fetch;

  return async function streamChat(
    input: ChatInput,
  ): Promise<AsyncIterable<ChatChunk>> {
    const response = await request(`${options.baseUrl}/chat/completions`, {
      method: "POST",
      signal: input.signal,
      headers: {
        Authorization: `Bearer ${options.apiKey}`,
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify({
        model: input.model,
        messages: input.messages,
        temperature: input.temperature,
        max_tokens: input.maxTokens,
        stream: true,
      }),
    });

    if (!response.ok || !response.body) {
      // The body may hold provider details. It is read only to free the connection.
      await response.body?.cancel().catch(() => {});
      throw new ProviderError(
        response.status,
        `Chat request failed (${response.status})`,
      );
    }

    const type = response.headers.get("content-type") ?? "";
    if (type.includes("application/json"))
      return fromJson((await response.json()) as CompletionChunk);
    return fromStream(response.body);
  };
}

// --- Readers ---
async function* fromStream(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<ChatChunk> {
  let reason: "stop" | "length" = "stop";
  for await (const data of readSseData(body)) {
    if (data === "[DONE]") break;
    let chunk: CompletionChunk;
    try {
      chunk = JSON.parse(data) as CompletionChunk;
    } catch {
      continue; // A keep-alive or a malformed line. The next chunk carries on
    }
    if (chunk.error)
      throw new ProviderError(502, "The provider reported an error mid-stream");
    const choice = chunk.choices?.[0];
    const text =
      choice?.delta?.content ?? choice?.message?.content ?? chunk.response;
    if (text) yield { type: "text", text };
    if (choice?.finish_reason === "length") reason = "length";
  }
  yield { type: "finish", reason };
}

async function* fromJson(
  completion: CompletionChunk,
): AsyncGenerator<ChatChunk> {
  const choice = completion.choices?.[0];
  const text = choice?.message?.content ?? completion.response;
  if (typeof text !== "string")
    throw new ProviderError(502, "The provider returned no reply");
  yield { type: "text", text };
  yield {
    type: "finish",
    reason: choice?.finish_reason === "length" ? "length" : "stop",
  };
}
