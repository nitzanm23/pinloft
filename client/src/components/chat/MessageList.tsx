/**
 * PinLoft: message list.
 *
 * The messages of a conversation, the reply being written, and the note when a reply did not
 * arrive. An empty conversation shows its starters instead.
 */

import { RotateCcw, TriangleAlert, X } from "lucide-react";
import { useConversations } from "../../state/conversations.ts";
import {
  useGeneration,
  type ActiveGeneration,
  type GenerationFailure,
} from "../../state/generation.ts";
import type { Conversation } from "../../state/model.ts";
import { Button } from "../ui/Button.tsx";
import { EmptyState } from "./EmptyState.tsx";
import { LazyMarkdown as Markdown } from "./LazyMarkdown.tsx";
import { MessageItem } from "./MessageItem.tsx";

interface MessageListProps {
  conversation: Conversation | undefined;
  writing: ActiveGeneration | null;
  failure: GenerationFailure | null;
  /** True when the last reply can be written again: nothing is running and the server is up. */
  canRegenerate: boolean;
  online: boolean;
  /** The readable name of a model id. */
  modelLabel: (modelId?: string) => string | undefined;
  onPickStarter: (prompt: string, mode: "chat" | "image") => void;
}

/** Every message with its pin and regenerate actions, then the reply in progress or its failure. */
export function MessageList({
  conversation,
  writing,
  failure,
  canRegenerate,
  online,
  modelLabel,
  onPickStarter,
}: MessageListProps) {
  const { pin, unpin } = useConversations.getState();
  const messages = conversation?.messages ?? [];
  const pins = conversation?.pins ?? [];
  const lastIndex = messages.length - 1;
  const wholePin = (messageId: string) =>
    pins.find(
      (item) => item.messageId === messageId && item.kind !== "passage",
    );

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-6 sm:px-6">
      {!messages.length && !writing && <EmptyState onPick={onPickStarter} />}

      {messages.map((message, index) => (
        <MessageItem
          key={message.id}
          message={message}
          prompt={message.image ? messages[index - 1]?.content : undefined}
          modelLabel={
            message.role === "assistant" ? modelLabel(message.model) : undefined
          }
          pinned={Boolean(wholePin(message.id))}
          onPin={
            conversation && message.role === "assistant"
              ? (passage) =>
                  pin(conversation.id, {
                    kind: passage
                      ? "passage"
                      : message.image
                        ? "image"
                        : "reply",
                    messageId: message.id,
                    text: passage,
                  })
              : undefined
          }
          onUnpin={() => {
            const pinned = wholePin(message.id);
            if (conversation && pinned) unpin(conversation.id, pinned.id);
          }}
          onRegenerate={
            conversation &&
            index === lastIndex &&
            message.role === "assistant" &&
            canRegenerate
              ? () => useGeneration.getState().regenerate(conversation.id)
              : undefined
          }
        />
      ))}

      {writing && (
        <Pending
          text={writing.text}
          mode={writing.mode}
          prompt={messages[lastIndex]?.content ?? ""}
        />
      )}

      {failure && <ReplyFailure message={failure.message} online={online} />}
    </div>
  );
}

// --- Pending reply ---
interface PendingProps {
  text: string;
  mode: "chat" | "image";
  /** The prompt of a picture being made, written on its frame. */
  prompt: string;
}

/** The reply as it streams in, or the frame of a picture still developing. */
function Pending({ text, mode, prompt }: PendingProps) {
  if (mode === "image")
    return (
      <figure className="paper w-full max-w-md p-2.5 pb-0">
        <div className="developing flex aspect-square items-end p-4">
          <p className="text-sm text-white/80">
            Creating the image. This can take up to a minute.
          </p>
        </div>
        <figcaption className="px-1 pt-2 pb-2.5 font-hand text-[1.2rem] leading-tight">
          <span className="line-clamp-2">{prompt}</span>
        </figcaption>
      </figure>
    );
  // The reply is formatted as it arrives. The cursor follows the last block (see .streaming).
  return (
    <div className="reply streaming" aria-busy="true">
      {text ? <Markdown text={text} /> : <p />}
    </div>
  );
}

// --- Failure ---
/** Why the reply did not arrive, with Try again and Dismiss. */
function ReplyFailure({
  message,
  online,
}: {
  message: string;
  online: boolean;
}) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-xl border border-danger/40 bg-danger-soft p-4"
    >
      <TriangleAlert
        size={19}
        aria-hidden="true"
        className="mt-0.5 shrink-0 text-danger"
      />
      <div className="min-w-0 flex-1">
        <p className="font-medium">The reply did not arrive</p>
        <p className="mt-1 text-[0.95rem] text-ink/85">{message}</p>
        <Button
          size="sm"
          className="mt-3"
          disabled={!online}
          onClick={() => useGeneration.getState().retry()}
        >
          <RotateCcw size={15} aria-hidden="true" />
          Try again
        </Button>
      </div>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => useGeneration.getState().dismissFailure()}
        className="cursor-pointer rounded-md p-1 text-muted hover:text-ink"
      >
        <X size={17} aria-hidden="true" />
      </button>
    </div>
  );
}
