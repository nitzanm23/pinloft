/**
 * PinLoft: generation.
 *
 * Sends messages and receives replies. It lives outside the components, so a reply keeps
 * streaming when the page changes (a first message creates the conversation and moves to its
 * address mid-reply). One generation runs at a time. The streamed text is held here until the reply
 * ends, and only then saved to the conversation, so storage is written once per reply, not once
 * per word.
 */

import { create } from "zustand";
import {
  MAX_CHAT_MESSAGES,
  MAX_CONTEXT_CHARS,
  MAX_IMAGE_PROMPT_CHARS,
  MAX_MESSAGE_CHARS,
  type ChatMessage,
} from "@pinloft/shared";
import { ApiError, generateImage, streamChat } from "../lib/api.ts";
import { deleteImages, saveImage } from "../lib/image-store.ts";
import { imageIds, useConversations } from "./conversations.ts";
import type { Conversation, Message, Mode } from "./model.ts";
import { findPersona } from "./personas.ts";
import { useServer } from "./server.ts";
import { useSettings } from "./settings.ts";

export interface ActiveGeneration {
  conversationId: string;
  mode: Mode;
  /** The reply so far (chat only). */
  text: string;
  model: string;
}

export interface GenerationFailure {
  conversationId: string;
  mode: Mode;
  message: string;
}

interface GenerationState {
  active: ActiveGeneration | null;
  failure: GenerationFailure | null;
  /**
   * Adds the user's message (creating the conversation when there is none yet) and starts the
   * reply. Returns the conversation's id, or null if nothing was sent.
   */
  send: (input: {
    conversationId: string | null;
    text: string;
    mode: Mode;
  }) => string | null;
  /** Replaces the last reply of a conversation with a new one. */
  regenerate: (conversationId: string) => void;
  /** Tries the failed reply again. */
  retry: () => void;
  /** Stops the reply. Text written so far is kept and marked as stopped. */
  stop: () => void;
  dismissFailure: () => void;
}

let controller: AbortController | null = null;

export const useGeneration = create<GenerationState>((set, get) => {
  // --- Running a reply ---
  async function run(conversation: Conversation, mode: Mode) {
    const config = useServer.getState().config;
    const settings = useSettings.getState();
    const model =
      mode === "chat"
        ? pick(settings.chatModel, config?.chat)
        : pick(settings.imageModel, config?.image);

    const abort = new AbortController();
    controller = abort;
    set({
      active: { conversationId: conversation.id, mode, text: "", model },
      failure: null,
    });

    try {
      const reply =
        mode === "chat"
          ? await chatReply(
              conversation,
              model,
              settings.temperature,
              abort.signal,
            )
          : await imageReply(conversation, model, abort.signal);
      commit(conversation.id, reply);
    } catch (error) {
      if (abort.signal.aborted) return;
      set({
        failure: {
          conversationId: conversation.id,
          mode,
          message:
            error instanceof Error
              ? error.message
              : "The request failed. Try again.",
        },
      });
    } finally {
      if (controller === abort) {
        controller = null;
        set({ active: null });
      }
    }
  }

  async function chatReply(
    conversation: Conversation,
    model: string,
    temperature: number,
    signal: AbortSignal,
  ): Promise<Message> {
    const persona = findPersona(
      conversation.personaId,
      useSettings.getState().customPersonas,
    );
    const messages = buildContext(persona.instruction, conversation.messages);
    let ending: Message["ending"];

    for await (const event of streamChat(
      { messages, model: model || undefined, temperature },
      signal,
    )) {
      if (event.type === "start") update({ model: event.model });
      else if (event.type === "delta")
        update({ text: (get().active?.text ?? "") + event.text });
      else if (event.type === "done")
        ending = event.finishReason === "length" ? "length" : undefined;
      else throw new ApiError(event.code, event.message);
    }

    const active = get().active;
    if (!active?.text.trim())
      throw new ApiError(
        "provider_error",
        "The model sent an empty reply. Try again or pick another model.",
      );
    return message({
      role: "assistant",
      content: active.text,
      mode: "chat",
      model: active.model,
      ending,
    });
  }

  async function imageReply(
    conversation: Conversation,
    model: string,
    signal: AbortSignal,
  ) {
    const prompt = conversation.messages.at(-1)!.content;
    const result = await generateImage(
      { prompt, model: model || undefined },
      signal,
    );
    const id = crypto.randomUUID();
    try {
      await saveImage(id, result.blob);
    } catch {
      throw new Error(
        "The image could not be saved in this browser. Free some space and try again.",
      );
    }
    return message({
      role: "assistant",
      content: "",
      mode: "image",
      model: result.model || model,
      image: { id, mimeType: result.blob.type },
    });
  }

  function update(patch: Partial<ActiveGeneration>) {
    const active = get().active;
    if (active) set({ active: { ...active, ...patch } });
  }

  /** Saves the reply, unless its conversation was deleted while it was being written. A picture is
   * also pinned to the conversation's wall. */
  function commit(conversationId: string, reply: Message) {
    const exists = useConversations
      .getState()
      .conversations.some((item) => item.id === conversationId);
    if (!exists) {
      void deleteImages(imageIds([reply])).catch(() => {});
      return;
    }
    const store = useConversations.getState();
    store.append(conversationId, reply);
    // A new picture goes straight onto the conversation's wall.
    if (reply.image)
      store.pin(conversationId, { kind: "image", messageId: reply.id });
  }

  // --- Actions ---
  return {
    active: null,
    failure: null,

    send({ conversationId, text, mode }) {
      const content = text.trim();
      const limit =
        mode === "image" ? MAX_IMAGE_PROMPT_CHARS : MAX_MESSAGE_CHARS;
      if (get().active || !content || content.length > limit) return null;

      const store = useConversations.getState();
      const userMessage = message({ role: "user", content, mode });
      let conversation = conversationId
        ? store.conversations.find((item) => item.id === conversationId)
        : undefined;

      if (conversation) {
        store.append(conversation.id, userMessage);
      } else {
        conversation = store.create({
          firstMessage: userMessage,
          personaId: useSettings.getState().personaId,
        });
      }
      const latest = useConversations
        .getState()
        .conversations.find((item) => item.id === conversation.id)!;
      void run(latest, mode);
      return latest.id;
    },

    regenerate(conversationId) {
      if (get().active) return;
      const store = useConversations.getState();
      const conversation = store.conversations.find(
        (item) => item.id === conversationId,
      );
      const last = conversation?.messages.at(-1);
      if (!conversation || last?.role !== "assistant") return;

      const removed = store.truncate(
        conversationId,
        conversation.messages.length - 1,
      );
      void deleteImages(imageIds(removed)).catch(() => {});
      const updated = useConversations
        .getState()
        .conversations.find((item) => item.id === conversationId)!;
      void run(updated, last.mode);
    },

    retry() {
      const failure = get().failure;
      if (!failure || get().active) return;
      const conversation = useConversations
        .getState()
        .conversations.find((item) => item.id === failure.conversationId);
      // Only a conversation still waiting for its reply can be retried.
      if (conversation?.messages.at(-1)?.role === "user")
        void run(conversation, failure.mode);
      else set({ failure: null });
    },

    stop() {
      const active = get().active;
      if (!active) return;
      controller?.abort();
      controller = null;
      set({ active: null });
      if (active.mode === "chat" && active.text.trim())
        commit(
          active.conversationId,
          message({
            role: "assistant",
            content: active.text,
            mode: "chat",
            model: active.model,
            ending: "stopped",
          }),
        );
    },

    dismissFailure: () => set({ failure: null }),
  };
});

// --- Context ---
/**
 * Builds the messages sent with a chat request: the persona's instruction, then as many recent
 * text messages as the shared limits allow. Image requests and generated pictures are left out.
 * Text models cannot see them.
 */
export function buildContext(
  instruction: string,
  messages: Message[],
): ChatMessage[] {
  const system: ChatMessage = { role: "system", content: instruction };
  const history = messages.filter(
    (item) => item.mode === "chat" && item.content.trim(),
  );
  const kept: ChatMessage[] = [];
  let chars = system.content.length;

  for (let i = history.length - 1; i >= 0; i--) {
    const item = history[i]!;
    if (
      kept.length + 1 >= MAX_CHAT_MESSAGES ||
      chars + item.content.length > MAX_CONTEXT_CHARS
    )
      break;
    kept.unshift({ role: item.role, content: item.content });
    chars += item.content.length;
  }
  // A model expects the conversation to open with the user, not with a cut-off reply.
  while (kept[0]?.role === "assistant") kept.shift();
  return [system, ...kept];
}

// --- Helpers ---
function pick(
  chosen: string | null,
  offered: { models: { id: string }[]; defaultModel: string } | undefined,
) {
  if (!offered) return chosen ?? "";
  return chosen && offered.models.some((model) => model.id === chosen)
    ? chosen
    : offered.defaultModel;
}

function message(fields: Omit<Message, "id" | "createdAt">): Message {
  const result: Message = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    ...fields,
  };
  // Optional fields are left out rather than stored as undefined.
  if (result.ending === undefined) delete result.ending;
  if (!result.model) delete result.model;
  return result;
}
