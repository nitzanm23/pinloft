/**
 * PinLoft: AI provider interface.
 *
 * The routes only know this interface. Each provider (Cloudflare Workers AI, Hugging Face, the
 * local mock) implements it, so switching providers is one environment variable and the routes
 * never change.
 */

import type { ChatMessage } from "@pinloft/shared";

export interface ChatInput {
  model: string;
  messages: ChatMessage[];
  temperature: number;
  maxTokens: number;
  signal: AbortSignal;
}

/** A piece of a streamed reply: more text, or the reason the model stopped. */
export type ChatChunk =
  | { type: "text"; text: string }
  | { type: "finish"; reason: "stop" | "length" };

export interface ImageInput {
  model: string;
  prompt: string;
  signal: AbortSignal;
}

export interface GeneratedImage {
  bytes: Uint8Array;
  mimeType: string;
}

export interface AiProvider {
  /**
   * Starts a reply. Resolves once the provider has accepted the request, so a rejected key or an
   * unknown model fails before the server starts streaming; the returned stream then yields the
   * reply as it is written.
   */
  streamChat(input: ChatInput): Promise<AsyncIterable<ChatChunk>>;
  /** Generates one image from a prompt. */
  generateImage(input: ImageInput): Promise<GeneratedImage>;
}
