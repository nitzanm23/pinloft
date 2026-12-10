/**
 * PinLoft: empty state.
 *
 * What a new conversation shows before its first message: the pinned polaroid mark, a short
 * invitation, and four starters. Two write, two draw. Choosing one fills the message box
 * and switches the mode, and nothing is sent until the user presses Send.
 */

import { ImageIcon, MessageSquare } from "lucide-react";
import type { Mode } from "../../state/model.ts";
import { Mark } from "../ui/Mark.tsx";

export const STARTERS: Array<{ mode: Mode; title: string; prompt: string }> = [
  {
    mode: "chat",
    title: "Plan a full-stack feature",
    prompt:
      "I want to add saved favorites to a React and Express app. Walk me through the API endpoints, the data model, and the React state, with short code examples.",
  },
  {
    mode: "chat",
    title: "Explain a concept simply",
    prompt:
      "Explain how Server-Sent Events work, compared with WebSockets, for someone who knows HTTP but has never streamed data.",
  },
  {
    mode: "image",
    title: "Sketch a scene",
    prompt:
      "A sunlit artist's loft with tall factory windows, plants on the sill, and a desk covered in sketches, warm morning light, watercolor illustration",
  },
  {
    mode: "image",
    title: "Design an app icon",
    prompt:
      "A minimal app icon of a paper boat on a teal background, flat vector style, soft shadow, centered, no text",
  },
];

interface EmptyStateProps {
  onPick: (prompt: string, mode: Mode) => void;
}

/**
 * The invitation shown in a conversation without messages.
 */
export function EmptyState({ onPick }: EmptyStateProps) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center px-1 py-10 text-center sm:py-16">
      <Mark size={64} className="text-ink" />
      <h2 className="mt-6 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
        What are we making today?
      </h2>
      <p className="mt-3 max-w-md text-[1.05rem] text-balance text-muted">
        Ask a question, draft something, or switch to Image and describe a
        picture. Replies can be wrong, so check what matters.
      </p>
      <ul className="mt-9 grid w-full gap-3 text-left sm:grid-cols-2">
        {STARTERS.map((starter) => {
          const Icon = starter.mode === "image" ? ImageIcon : MessageSquare;
          return (
            <li key={starter.title}>
              <button
                type="button"
                onClick={() => onPick(starter.prompt, starter.mode)}
                className="flex h-full w-full cursor-pointer flex-col gap-1.5 rounded-xl border border-line bg-panel p-4 text-left transition-colors hover:border-accent/50 hover:bg-raised"
              >
                <span className="flex items-center gap-2 font-medium">
                  <Icon size={16} aria-hidden="true" className="text-accent" />
                  {starter.title}
                </span>
                <span className="line-clamp-2 text-sm text-muted">
                  {starter.prompt}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
