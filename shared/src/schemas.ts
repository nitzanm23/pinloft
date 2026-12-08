/**
 * PinLoft: API schemas.
 *
 * The single definition of every request and response between client and server. The server
 * validates each request body with these schemas; the client validates each response, so a change
 * on one side that breaks the other fails a test instead of failing in the browser.
 */

import { z } from "zod";
import {
  MAX_CHAT_MESSAGES,
  MAX_CONTEXT_CHARS,
  MAX_IMAGE_PROMPT_CHARS,
  MAX_MESSAGE_CHARS,
  TEMPERATURE,
} from "./limits.ts";

// --- Shared pieces ---
const modelId = z.string().trim().min(1).max(200);

const notBlank = (max: number) =>
  z
    .string()
    .max(max, `Must be ${max.toLocaleString("en-US")} characters or fewer`)
    .refine((value) => value.trim().length > 0, "Must not be empty");

// --- Chat ---
export const chatMessageSchema = z.object({
  role: z.enum(["system", "user", "assistant"]),
  content: notBlank(MAX_MESSAGE_CHARS),
});

export const chatRequestSchema = z.strictObject({
  messages: z
    .array(chatMessageSchema)
    .min(1, "Send at least one message")
    .max(MAX_CHAT_MESSAGES, `Send at most ${MAX_CHAT_MESSAGES} messages`)
    .refine(
      (messages) => messages.at(-1)?.role === "user",
      "The last message must come from the user",
    )
    .refine(
      (messages) =>
        messages.reduce((sum, message) => sum + message.content.length, 0) <=
        MAX_CONTEXT_CHARS,
      `The conversation sent must be ${MAX_CONTEXT_CHARS.toLocaleString("en-US")} characters or fewer`,
    ),
  model: modelId.optional(),
  temperature: z.number().min(TEMPERATURE.min).max(TEMPERATURE.max).optional(),
});

// --- Images ---
export const imageRequestSchema = z.strictObject({
  prompt: notBlank(MAX_IMAGE_PROMPT_CHARS),
  model: modelId.optional(),
});

// --- Server configuration ---
export const modelOptionSchema = z.object({
  id: modelId,
  label: z.string().min(1),
});

export const configResponseSchema = z.object({
  provider: z.object({
    id: z.enum(["cloudflare", "huggingface", "mock"]),
    label: z.string().min(1),
  }),
  chat: z.object({
    models: z.array(modelOptionSchema).min(1),
    defaultModel: modelId,
  }),
  image: z.object({
    models: z.array(modelOptionSchema).min(1),
    defaultModel: modelId,
  }),
});

export const healthResponseSchema = z.object({ status: z.literal("ok") });

// --- Errors ---
export const errorCodes = [
  "invalid_request",
  "not_found",
  "payload_too_large",
  "rate_limited",
  "daily_limit",
  "model_unavailable",
  "provider_auth",
  "provider_quota",
  "provider_busy",
  "provider_timeout",
  "provider_error",
  "internal_error",
] as const;

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.enum(errorCodes),
    message: z.string().min(1),
  }),
});

// --- Chat stream events ---
/** What the server sends while a reply streams, one Server-Sent Event at a time. */
export const streamEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("start"), model: modelId }),
  z.object({ type: z.literal("delta"), text: z.string() }),
  z.object({
    type: z.literal("done"),
    finishReason: z.enum(["stop", "length"]),
  }),
  z.object({
    type: z.literal("error"),
    code: z.enum(errorCodes),
    message: z.string().min(1),
  }),
]);

// --- Types ---
export type ChatMessage = z.infer<typeof chatMessageSchema>;
export type ChatRequest = z.infer<typeof chatRequestSchema>;
export type ImageRequest = z.infer<typeof imageRequestSchema>;
export type ModelOption = z.infer<typeof modelOptionSchema>;
export type ConfigResponse = z.infer<typeof configResponseSchema>;
export type ProviderId = ConfigResponse["provider"]["id"];
export type ErrorCode = (typeof errorCodes)[number];
export type ApiError = z.infer<typeof apiErrorSchema>;
export type StreamEvent = z.infer<typeof streamEventSchema>;
