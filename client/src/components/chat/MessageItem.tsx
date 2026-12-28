/**
 * PinLoft: message.
 *
 * One turn of a conversation. The user's words sit in a compact card on the right. A reply reads
 * like a page, set in a serif. A generated picture arrives as a polaroid. Below a reply or picture
 * sit its tools: copy or download, pin, regenerate. Each message carries an anchor (m-<id>) so
 * the wall can bring it into view.
 */

import clsx from "clsx";
import { Download, ImageIcon, Pin, RefreshCw } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { useImageUrl } from "../../hooks/use-image-url.ts";
import { useSelectionWithin } from "../../hooks/use-selection-within.ts";
import type { Message } from "../../state/model.ts";
import { Polaroid } from "../wall/Polaroid.tsx";
import { CopyButton } from "./CopyButton.tsx";
import { LazyMarkdown as Markdown } from "./LazyMarkdown.tsx";

/** A picture this recent when it first renders has just arrived, so it develops on screen. */
const FRESH_MS = 8000;

interface MessageItemProps {
  message: Message;
  /** The prompt a picture was drawn from, used for its caption, description, and file name. */
  prompt?: string;
  modelLabel?: string;
  /** Whether the whole reply or picture is on the wall. */
  pinned?: boolean;
  /** Pins the whole message, or with text, a passage of it. */
  onPin?: (passage?: string) => void;
  onUnpin?: () => void;
  onRegenerate?: () => void;
}

/**
 * Renders one message.
 */
export function MessageItem(props: MessageItemProps) {
  const { message } = props;
  if (message.role === "user")
    return (
      <div id={`m-${message.id}`} className="flex justify-end">
        <div className="max-w-[min(34rem,88%)] rounded-2xl rounded-br-md border border-line bg-raised px-4 py-3 shadow-sm">
          {message.mode === "image" && (
            <p className="mb-1 flex items-center gap-1.5 text-sm font-medium text-accent">
              <ImageIcon size={15} aria-hidden="true" />
              Image prompt
            </p>
          )}
          <p className="text-[0.98rem] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
            {message.content}
          </p>
        </div>
      </div>
    );

  return message.image ? (
    <ImageReply {...props} image={message.image} />
  ) : (
    <WrittenReply {...props} />
  );
}

// --- Written reply ---
function WrittenReply({
  message,
  modelLabel,
  pinned = false,
  onPin,
  onUnpin,
  onRegenerate,
}: MessageItemProps) {
  const reply = useRef<HTMLDivElement>(null);
  const selection = useSelectionWithin(reply);

  return (
    <article id={`m-${message.id}`} aria-label="Reply">
      <div ref={reply} className="reply">
        <Markdown text={message.content} />
      </div>
      {message.ending && (
        <p className="mt-3 text-sm text-muted">
          {message.ending === "stopped"
            ? "You stopped this reply."
            : "The reply reached its length limit. Ask the model to continue."}
        </p>
      )}
      <Toolbar>
        <CopyButton text={message.content} label="Copy reply" />
        {onPin &&
          (selection ? (
            <button
              type="button"
              // Keeps the selection (and focus) where it is while the pointer is down.
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => {
                onPin(selection);
                document.getSelection()?.removeAllRanges();
              }}
              className={clsx(toolClass, "bg-persona/12 font-medium text-ink")}
            >
              <Pin size={15} aria-hidden="true" className="text-persona" />
              Pin selection
            </button>
          ) : (
            <PinToggle pinned={pinned} onPin={onPin} onUnpin={onUnpin} />
          ))}
        {onRegenerate && <RegenerateButton onClick={onRegenerate} />}
        {modelLabel && <span className="px-2">{modelLabel}</span>}
      </Toolbar>
    </article>
  );
}

// --- Picture ---
function ImageReply({
  message,
  image: { id },
  prompt = "",
  modelLabel,
  pinned = false,
  onPin,
  onUnpin,
  onRegenerate,
}: MessageItemProps & { image: NonNullable<Message["image"]> }) {
  const image = useImageUrl(id);
  // Decided once, when the picture first appears. A later visit shows it already developed.
  const [fresh] = useState(
    () => Date.now() - Date.parse(message.createdAt) < FRESH_MS,
  );

  return (
    <article id={`m-${message.id}`} aria-label="Reply">
      <Polaroid
        image={image}
        prompt={prompt}
        develop={fresh}
        className="w-full max-w-md"
      />
      <Toolbar>
        {image.status === "ready" && (
          <a
            href={image.url}
            download={fileName(prompt, image.blob.type)}
            className={toolClass}
          >
            <Download size={15} aria-hidden="true" />
            Download
          </a>
        )}
        {onPin && <PinToggle pinned={pinned} onPin={onPin} onUnpin={onUnpin} />}
        {onRegenerate && <RegenerateButton onClick={onRegenerate} />}
        {modelLabel && <span className="px-2">{modelLabel}</span>}
      </Toolbar>
    </article>
  );
}

// --- Tools ---
const toolClass =
  "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2 transition-colors hover:bg-ink/5 hover:text-ink dark:hover:bg-white/5";

function Toolbar({ children }: { children: ReactNode }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1 text-sm text-muted">
      {children}
    </div>
  );
}

/** Pins or unpins the whole reply or picture. Its pressed state says which. */
function PinToggle({
  pinned,
  onPin,
  onUnpin,
}: {
  pinned: boolean;
  onPin: () => void;
  onUnpin?: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={pinned}
      onClick={() => (pinned ? onUnpin?.() : onPin())}
      className={clsx(toolClass, pinned && "bg-persona/12 text-ink")}
    >
      <Pin
        size={15}
        aria-hidden="true"
        className={clsx(pinned && "fill-persona text-persona")}
      />
      Pin to wall
    </button>
  );
}

function RegenerateButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={toolClass}>
      <RefreshCw size={15} aria-hidden="true" />
      Regenerate
    </button>
  );
}

/** A file name from the prompt's first words, such as "lighthouse-at-dawn.jpg". */
function fileName(prompt: string, type: string): string {
  const extension =
    {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "image/svg+xml": "svg",
    }[type] ?? "img";
  const slug = prompt
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40)
    .replace(/-$/, "");
  return `${slug || "pinloft-image"}.${extension}`;
}
