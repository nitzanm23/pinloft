/**
 * PinLoft: request cancellation.
 *
 * Gives each provider call a signal that aborts when the browser goes away (the user pressed Stop
 * or closed the tab) or when the call runs too long, so the server never keeps paying for a reply
 * nobody will read.
 */

import type { Response } from "express";

/**
 * Returns a signal that aborts when the response closes early or after timeoutMs.
 */
export function requestSignal(res: Response, timeoutMs: number): AbortSignal {
  const closed = new AbortController();
  res.on("close", () => {
    if (!res.writableFinished) closed.abort();
  });
  return AbortSignal.any([closed.signal, AbortSignal.timeout(timeoutMs)]);
}
