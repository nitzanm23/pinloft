/**
 * PinLoft: composer notice.
 *
 * The one-line note above the composer: a reply still running in another conversation, or a
 * server that is waking up or out of reach.
 */

import type { ReactNode } from "react";
import { useGeneration } from "../../state/generation.ts";
import { useServer } from "../../state/server.ts";

/** The note for this conversation, or nothing when it can send. */
export function ComposerNotice({ busyElsewhere }: { busyElsewhere: boolean }) {
  if (busyElsewhere)
    return (
      <Notice text="A reply is still being written in another conversation.">
        <button
          type="button"
          onClick={() => useGeneration.getState().stop()}
          className="cursor-pointer font-medium text-accent underline underline-offset-2"
        >
          Stop it
        </button>
      </Notice>
    );
  return <ConnectionNotice />;
}

/** Shows when the server is waking or unreachable, with Try again when it is offline. */
function ConnectionNotice() {
  const status = useServer((state) => state.status);
  const connect = useServer((state) => state.connect);

  // A normal connection takes a moment and needs no note (the sidebar shows it). A note that came
  // and went would shift the page.
  if (status === "connecting" || status === "online") return null;

  return (
    <Notice
      text={
        status === "waking"
          ? "Waking the server. The free host pauses it when nobody is using it. It is usually ready within a minute."
          : "Can't reach the PinLoft server right now."
      }
    >
      {status === "offline" && (
        <button
          type="button"
          onClick={() => void connect()}
          className="cursor-pointer font-medium text-accent underline underline-offset-2"
        >
          Try again
        </button>
      )}
    </Notice>
  );
}

/** A one-line note above the composer, with an optional action. */
function Notice({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center gap-2 rounded-lg bg-panel px-3 py-2 text-sm text-muted">
      <span className="flex-1">{text}</span>
      {children}
    </div>
  );
}
