/**
 * PinLoft: conversations store.
 *
 * Every conversation and its messages, newest first, saved in this browser as
 * pinloft:conversations:v1, together with each conversation's wall of pins. Pictures are not saved
 * here. Messages point to them in the image store, and deleting a conversation deletes its
 * pictures too.
 */

import { z } from "zod";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { clearImages, deleteImages } from "../lib/image-store.ts";
import {
  conversationSchema,
  MAX_PASSAGE_CHARS,
  type Conversation,
  type Message,
  type Pin,
} from "./model.ts";
import { validatedStorage } from "./storage.ts";

const savedSchema = z.object({ conversations: z.array(conversationSchema) });

/** The longest automatic title. The full first message stays in the conversation. */
const TITLE_LENGTH = 60;

interface ConversationsState {
  conversations: Conversation[];
  create: (input: { firstMessage: Message; personaId: string }) => Conversation;
  append: (id: string, message: Message) => void;
  /** Removes messages from index on (inclusive), and their pins, and returns them. */
  truncate: (id: string, index: number) => Message[];
  /** Pins a picture, a whole reply, or (with text) a passage of one. Returns the pin. */
  pin: (
    id: string,
    input: { kind: Pin["kind"]; messageId: string; text?: string },
  ) => Pin | undefined;
  unpin: (id: string, pinId: string) => void;
  rename: (id: string, title: string) => void;
  setPersona: (id: string, personaId: string) => void;
  remove: (id: string) => void;
  clear: () => void;
}

export const useConversations = create<ConversationsState>()(
  persist(
    (set, get) => ({
      conversations: [],

      create({ firstMessage, personaId }) {
        const now = new Date().toISOString();
        const conversation: Conversation = {
          id: crypto.randomUUID(),
          title: titleFrom(firstMessage.content),
          personaId,
          createdAt: now,
          updatedAt: now,
          messages: [firstMessage],
          pins: [],
        };
        set((state) => ({
          conversations: [conversation, ...state.conversations],
        }));
        return conversation;
      },

      append(id, message) {
        set((state) => ({
          // The conversation moves to the top of the list, like any recently used item.
          conversations: moveToTop(state.conversations, id, (conversation) => ({
            ...conversation,
            messages: [...conversation.messages, message],
            updatedAt: message.createdAt,
          })),
        }));
      },

      truncate(id, index) {
        const conversation = get().conversations.find((item) => item.id === id);
        if (!conversation) return [];
        const removed = conversation.messages.slice(index);
        const gone = new Set(removed.map((message) => message.id));
        set((state) => ({
          conversations: state.conversations.map((item) =>
            item.id === id
              ? {
                  ...item,
                  messages: item.messages.slice(0, index),
                  pins: item.pins.filter((pin) => !gone.has(pin.messageId)),
                }
              : item,
          ),
        }));
        return removed;
      },

      pin(id, { kind, messageId, text }) {
        const conversation = get().conversations.find((item) => item.id === id);
        if (!conversation?.messages.some((message) => message.id === messageId))
          return undefined;
        // A picture or a whole reply is pinned once. Passages may repeat.
        const existing = conversation.pins.find(
          (pin) => pin.kind === kind && pin.messageId === messageId,
        );
        if (existing && kind !== "passage") return existing;
        const passage = kind === "passage" ? clip(text ?? "") : undefined;
        if (kind === "passage" && !passage) return undefined;
        const pin: Pin = {
          id: crypto.randomUUID(),
          kind,
          messageId,
          ...(passage && { text: passage }),
          createdAt: new Date().toISOString(),
        };
        set((state) => ({
          conversations: state.conversations.map((item) =>
            item.id === id ? { ...item, pins: [...item.pins, pin] } : item,
          ),
        }));
        return pin;
      },

      unpin(id, pinId) {
        set((state) => ({
          conversations: state.conversations.map((item) =>
            item.id === id
              ? { ...item, pins: item.pins.filter((pin) => pin.id !== pinId) }
              : item,
          ),
        }));
      },

      rename(id, title) {
        const clean = title.trim().slice(0, 120);
        if (!clean) return;
        set((state) => ({
          conversations: state.conversations.map((item) =>
            item.id === id ? { ...item, title: clean } : item,
          ),
        }));
      },

      setPersona(id, personaId) {
        set((state) => ({
          conversations: state.conversations.map((item) =>
            item.id === id ? { ...item, personaId } : item,
          ),
        }));
      },

      remove(id) {
        const conversation = get().conversations.find((item) => item.id === id);
        set((state) => ({
          conversations: state.conversations.filter((item) => item.id !== id),
        }));
        if (conversation)
          void deleteImages(imageIds(conversation.messages)).catch(() => {});
      },

      clear() {
        set({ conversations: [] });
        void clearImages().catch(() => {});
      },
    }),
    {
      name: "pinloft:conversations:v1",
      version: 1,
      storage: validatedStorage(savedSchema),
      partialize: ({ conversations }) => ({ conversations }),
    },
  ),
);

// --- Helpers ---
/** A title from the first message: its first line, cut at a word near the limit. */
export function titleFrom(text: string): string {
  const line = text.trim().split("\n")[0]!.replace(/\s+/g, " ");
  if (line.length <= TITLE_LENGTH) return line || "New conversation";
  const cut = line.slice(0, TITLE_LENGTH);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 30 ? cut.lastIndexOf(" ") : TITLE_LENGTH).trimEnd()}...`;
}

/** A selected passage, with its spacing tidied, cut at a word if it is too long. */
export function clip(text: string): string {
  const clean = text
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (clean.length <= MAX_PASSAGE_CHARS) return clean;
  const cut = clean.slice(0, MAX_PASSAGE_CHARS);
  const space = cut.lastIndexOf(" ");
  return `${(space > MAX_PASSAGE_CHARS - 80 ? cut.slice(0, space) : cut).trimEnd()}...`;
}

/** The ids of the pictures in a list of messages. */
export function imageIds(messages: Message[]): string[] {
  return messages.flatMap((message) =>
    message.image ? [message.image.id] : [],
  );
}

function moveToTop(
  conversations: Conversation[],
  id: string,
  update: (conversation: Conversation) => Conversation,
): Conversation[] {
  const target = conversations.find((item) => item.id === id);
  if (!target) return conversations;
  return [update(target), ...conversations.filter((item) => item.id !== id)];
}
