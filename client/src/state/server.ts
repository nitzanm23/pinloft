/**
 * PinLoft: server connection.
 *
 * Connects to the API when the app opens and loads its configuration. A free host puts an idle
 * server to sleep, and the first request can take about a minute while it starts again. After a few
 * seconds the status changes to "waking" so the interface can say what is happening, and only after
 * the full wait does it give up and offer to try again.
 */

import { create } from "zustand";
import type { ConfigResponse } from "@pinloft/shared";
import { ApiError, checkHealth, fetchConfig } from "../lib/api.ts";

export type ServerStatus = "connecting" | "waking" | "online" | "offline";

interface ServerState {
  status: ServerStatus;
  config: ConfigResponse | null;
  connect: () => Promise<void>;
}

/** Timings in milliseconds. Exported so tests can shorten them. */
export const timing = {
  /** How long a normal answer may take before the status says the server is waking. */
  wakingAfter: 2_500,
  /** How long to keep trying before calling the server offline. */
  giveUpAfter: 90_000,
  /** Pause between attempts when a request fails quickly. */
  retryEvery: 3_000,
};

let attempt = 0;

export const useServer = create<ServerState>((set) => ({
  status: "connecting",
  config: null,

  async connect() {
    const current = ++attempt;
    const isCurrent = () => current === attempt;
    set({ status: "connecting" });
    const started = Date.now();
    const waking = setTimeout(
      () => isCurrent() && set({ status: "waking" }),
      timing.wakingAfter,
    );

    try {
      while (isCurrent()) {
        const left = timing.giveUpAfter - (Date.now() - started);
        if (left <= 0) break;
        try {
          // A sleeping instance holds the request open while it starts, so one call can last long.
          await checkHealth(AbortSignal.timeout(left));
          const config = await fetchConfig(AbortSignal.timeout(15_000));
          if (isCurrent()) set({ status: "online", config });
          return;
        } catch (error) {
          // A 4xx means the server is awake but refuses. Waiting will not help. A 5xx from the
          // host's proxy is normal while the instance starts, so it is retried.
          if (
            error instanceof ApiError &&
            error.status >= 400 &&
            error.status < 500
          )
            break;
          await new Promise((resolve) =>
            setTimeout(resolve, timing.retryEvery),
          );
        }
      }
      if (isCurrent()) set({ status: "offline" });
    } finally {
      clearTimeout(waking);
    }
  },
}));
