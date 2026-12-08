/**
 * PinLoft: request log.
 *
 * One line per finished request: method, path, status, and duration. Bodies are never logged, so
 * prompts and replies stay out of the hosting provider's logs.
 */

import type { RequestHandler } from "express";

/** Logs each request when its response finishes or the connection closes. */
export const requestLog: RequestHandler = (req, res, next) => {
  const started = performance.now();
  res.on("close", () => {
    const ms = Math.round(performance.now() - started);
    const outcome = res.writableFinished
      ? res.statusCode
      : `${res.statusCode} (closed early)`;
    console.log(
      `${req.method} ${req.originalUrl.split("?")[0]} ${outcome} ${ms}ms`,
    );
  });
  next();
};
