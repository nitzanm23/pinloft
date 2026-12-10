/**
 * PinLoft: saved data model.
 *
 * The shapes kept in this browser, defined as Zod schemas so saved data is checked when it loads.
 * Data that no longer matches (edited by hand, or written by a future version) is discarded instead
 * of breaking the app.
 */

import { z } from "zod";
import { MAX_SYSTEM_CHARS } from "@pinloft/shared";

// --- Messages ---
export const imageRefSchema = z.object({
  /** The key of the picture in the image store (IndexedDB). */
  id: z.string().min(1),
  mimeType: z.string().startsWith("image/"),
});

export const messageSchema = z.object({
  id: z.string().min(1),
  role: z.enum(["user", "assistant"]),
  /** The text, or for an image request, the prompt. Empty for a generated image. */
  content: z.string(),
  /** What the user asked for: a written reply or an image. */
  mode: z.enum(["chat", "image"]),
  createdAt: z.string(),
  model: z.string().optional(),
  image: imageRefSchema.optional(),
  /** "stopped": the user stopped the reply. "length": it reached the length limit. */
  ending: z.enum(["stopped", "length"]).optional(),
});

// --- Pins ---
/** The longest passage a pin keeps. A longer selection is cut at a word. */
export const MAX_PASSAGE_CHARS = 600;

/**
 * Something on a conversation's wall. "image" is a generated picture (pinned when it arrives),
 * "reply" a whole written reply, and "passage" a part of one the user selected before pinning.
 */
export const pinSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(["image", "reply", "passage"]),
  /** The message the pin came from. Removing the message removes the pin. */
  messageId: z.string().min(1),
  /** The selected words, for a passage only. */
  text: z
    .string()
    .min(1)
    .max(MAX_PASSAGE_CHARS + 3)
    .optional(),
  createdAt: z.string(),
});

// --- Conversations ---
export const conversationSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(120),
  personaId: z.string().min(1),
  createdAt: z.string(),
  updatedAt: z.string(),
  messages: z.array(messageSchema),
  pins: z.array(pinSchema).default([]),
});

// --- Personas ---
export const personaSchema = z.object({
  id: z.string().min(1),
  name: z
    .string()
    .trim()
    .min(2, "Use at least 2 characters")
    .max(40, "Use 40 characters or fewer"),
  instruction: z
    .string()
    .trim()
    .min(10, "Use at least 10 characters")
    .max(
      MAX_SYSTEM_CHARS,
      `Use ${MAX_SYSTEM_CHARS.toLocaleString("en-US")} characters or fewer`,
    ),
});

export type ImageRef = z.infer<typeof imageRefSchema>;
export type Message = z.infer<typeof messageSchema>;
export type Conversation = z.infer<typeof conversationSchema>;
export type Pin = z.infer<typeof pinSchema>;
export type Persona = z.infer<typeof personaSchema>;
export type Mode = Message["mode"];
