/**
 * PinLoft: the wall.
 *
 * Everything pinned in a conversation, on a pegboard: generated pictures as polaroids (pinned
 * when they arrive) and replies or selected passages as paper notes. Items hang in the order they
 * appear in the conversation. Choosing one shows it there, and each can be unpinned.
 */

import clsx from "clsx";
import { X } from "lucide-react";
import { useImageUrl } from "../../hooks/use-image-url.ts";
import { plainText } from "../../lib/plain-text.ts";
import type { Conversation, Message, Pin } from "../../state/model.ts";
import { Polaroid } from "./Polaroid.tsx";

interface WallProps {
  conversation: Conversation | undefined;
  /** False when a tab named Wall already heads it. */
  showTitle?: boolean;
  onShow: (messageId: string) => void;
  onUnpin: (pinId: string) => void;
}

/**
 * The wall of one conversation.
 */
export function Wall({
  conversation,
  showTitle = true,
  onShow,
  onUnpin,
}: WallProps) {
  const messages = conversation?.messages ?? [];
  const order = new Map(messages.map((message, index) => [message.id, index]));
  // Pins whose message is gone are skipped. The store removes them with their message anyway.
  const pins = (conversation?.pins ?? [])
    .filter((pin) => order.has(pin.messageId))
    .sort(
      (a, b) =>
        order.get(a.messageId)! - order.get(b.messageId)! ||
        a.createdAt.localeCompare(b.createdAt),
    );

  return (
    <div className="pegboard min-h-full px-5 pt-5 pb-10">
      <h2
        className={clsx(
          "mb-6 flex items-baseline justify-between text-sm font-semibold",
          !showTitle && "sr-only",
        )}
      >
        Wall
        {pins.length > 0 && (
          <span className="font-normal text-muted">
            {pins.length === 1 ? "1 pinned" : `${pins.length} pinned`}
          </span>
        )}
      </h2>

      {pins.length ? (
        <ul className="columns-[9rem] gap-5">
          {pins.map((pin) => {
            const index = order.get(pin.messageId)!;
            return (
              <WallItem
                key={pin.id}
                pin={pin}
                message={messages[index]!}
                prompt={messages[index - 1]?.content ?? ""}
                onShow={() => onShow(pin.messageId)}
                onUnpin={() => onUnpin(pin.id)}
              />
            );
          })}
        </ul>
      ) : (
        <div className="paper relative mx-auto max-w-72 rotate-[-1deg] px-5 pt-6 pb-5">
          <span className="pushpin" aria-hidden="true" />
          <p className="font-hand text-2xl leading-none">Nothing pinned yet</p>
          <p className="mt-3 text-sm leading-relaxed">
            Pictures you create are pinned here as they arrive. Pin a reply to
            keep it in view, or select part of one first to pin just that
            passage.
          </p>
        </div>
      )}
    </div>
  );
}

// --- Items ---
interface WallItemProps {
  pin: Pin;
  message: Message;
  /** The prompt a picture was drawn from. */
  prompt: string;
  onShow: () => void;
  onUnpin: () => void;
}

function WallItem({ pin, message, prompt, onShow, onUnpin }: WallItemProps) {
  const caption =
    pin.kind === "image"
      ? prompt
      : (pin.text ?? plainText(message.content)).slice(0, 160);
  return (
    <li className="wall-item group relative mb-6 break-inside-avoid">
      <button
        type="button"
        onClick={onShow}
        aria-label={`Show in the conversation: ${caption}`}
        className="block w-full cursor-pointer text-left"
      >
        {pin.kind === "image" && message.image ? (
          <PinnedImage id={message.image.id} prompt={prompt} />
        ) : (
          <div className="paper relative px-3.5 pt-5 pb-3">
            <span className="pushpin" aria-hidden="true" />
            <p className="line-clamp-8 font-serif text-[0.82rem] leading-relaxed whitespace-pre-line [overflow-wrap:anywhere]">
              {pin.text ?? plainText(message.content)}
            </p>
            <p className="mt-2 text-xs font-medium text-paper-ink/60">
              {pin.kind === "passage" ? "Passage" : "Reply"}
            </p>
          </div>
        )}
      </button>
      {/* Inside the card's corner: a button overflowing the item stops Chrome from balancing the
          columns. */}
      <button
        type="button"
        onClick={onUnpin}
        aria-label="Unpin"
        title="Unpin"
        className="absolute top-2 right-2 grid size-7 cursor-pointer place-items-center rounded-full border border-line bg-raised text-muted opacity-0 shadow-sm transition-opacity group-hover:opacity-100 hover:text-ink focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
      >
        <X size={14} aria-hidden="true" />
      </button>
    </li>
  );
}

function PinnedImage({ id, prompt }: { id: string; prompt: string }) {
  const image = useImageUrl(id);
  return (
    <Polaroid image={image} prompt={prompt}>
      <span className="pushpin z-10" aria-hidden="true" />
    </Polaroid>
  );
}
