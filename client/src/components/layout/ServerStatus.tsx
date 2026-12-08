/**
 * PinLoft: server status.
 *
 * One line at the foot of the sidebar: which AI provider the server uses, or that the server is
 * waking up, or that it cannot be reached, with a way to try again.
 */

import clsx from "clsx";
import { useServer } from "../../state/server.ts";

const dot: Record<string, string> = {
  online: "bg-emerald-500",
  connecting: "bg-muted animate-pulse",
  waking: "bg-sun animate-pulse",
  offline: "bg-danger",
};

/**
 * Shows the connection to the API.
 */
export function ServerStatus() {
  const status = useServer((state) => state.status);
  const provider = useServer((state) => state.config?.provider);
  const connect = useServer((state) => state.connect);

  return (
    <div
      role="status"
      className="flex min-h-9 items-center gap-2.5 text-sm text-muted"
    >
      <span
        aria-hidden="true"
        className={clsx("size-2 shrink-0 rounded-full", dot[status])}
      />
      {status === "online" && provider && (
        <span>Answers by {provider.label}</span>
      )}
      {status === "connecting" && <span>Connecting to the server</span>}
      {status === "waking" && <span>Waking the server</span>}
      {status === "offline" && (
        <span>
          Server offline.{" "}
          <button
            type="button"
            onClick={() => void connect()}
            className="cursor-pointer font-medium text-accent underline underline-offset-2"
          >
            Try again
          </button>
        </span>
      )}
    </div>
  );
}
