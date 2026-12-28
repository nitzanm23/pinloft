/**
 * PinLoft: studio tabs.
 *
 * On screens too narrow for the wall to sit beside the conversation, these two tabs switch between
 * them. They follow the ARIA tabs pattern: arrow keys move between tabs, and only the selected tab
 * is in the Tab order.
 */

import clsx from "clsx";
import { MessagesSquare, Pin } from "lucide-react";
import { useRef } from "react";

export type View = "conversation" | "wall";

export const VIEW_IDS = {
  conversation: { tab: "tab-conversation", panel: "panel-conversation" },
  wall: { tab: "tab-wall", panel: "panel-wall" },
} as const;

interface ViewTabsProps {
  view: View;
  onChange: (view: View) => void;
  pinCount: number;
}

/**
 * The Conversation and Wall tabs, with the number of pins on the wall.
 */
export function ViewTabs({ view, onChange: setView, pinCount }: ViewTabsProps) {
  const tabs = useRef<HTMLDivElement>(null);

  // Arrow keys, Home, and End move between the tabs (the ARIA tabs pattern).
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const target: View =
      event.key === "Home"
        ? "conversation"
        : event.key === "End"
          ? "wall"
          : view === "conversation"
            ? "wall"
            : "conversation";
    setView(target);
    tabs.current
      ?.querySelector<HTMLButtonElement>(`#${VIEW_IDS[target].tab}`)
      ?.focus();
  };

  const items = [
    { id: "conversation", label: "Conversation", Icon: MessagesSquare },
    { id: "wall", label: "Wall", Icon: Pin },
  ] as const;

  return (
    <div
      ref={tabs}
      role="tablist"
      aria-label="Studio"
      className="flex shrink-0 gap-1 border-b border-line px-2 sm:px-4"
    >
      {items.map(({ id, label, Icon }) => {
        const selected = view === id;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            id={VIEW_IDS[id].tab}
            aria-selected={selected}
            aria-controls={VIEW_IDS[id].panel}
            tabIndex={selected ? 0 : -1}
            onClick={() => setView(id)}
            onKeyDown={onKeyDown}
            className={clsx(
              "relative inline-flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 text-sm font-medium transition-colors sm:flex-none sm:px-4",
              selected ? "text-ink" : "text-muted hover:text-ink",
            )}
          >
            <Icon size={16} aria-hidden="true" />
            {label}
            {id === "wall" && pinCount > 0 && (
              <span className="rounded-full bg-ink/8 px-1.5 text-xs tabular-nums dark:bg-white/10">
                {pinCount}
              </span>
            )}
            {selected && (
              <span
                aria-hidden="true"
                className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-persona"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
