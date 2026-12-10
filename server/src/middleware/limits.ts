/**
 * PinLoft: usage limits.
 *
 * Two layers protect the provider allowance of a public demo. Per-address rate limits stop one
 * visitor from sending a burst. The daily budget caps the whole server, so the free allowance
 * cannot be used up by one busy day. The budget lives in memory: it resets at midnight UTC and when
 * the server restarts, which is enough for a single-instance demo.
 */

import type { RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import { AppError } from "../errors.ts";

// --- Rate limits ---
const perMinute = (limit: number, message: string): RequestHandler =>
  rateLimit({
    windowMs: 60_000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, _res, next) =>
      next(new AppError(429, "rate_limited", message)),
  });

/** Rate limits per client address. */
export const rateLimits = {
  api: () => perMinute(120, "Too many requests. Wait a minute and try again."),
  chat: () =>
    perMinute(
      20,
      "You are sending messages quickly. Wait a minute and try again.",
    ),
  image: () =>
    perMinute(
      6,
      "Images take a lot of computing. Wait a minute and try again.",
    ),
};

// --- Daily budget ---
export type BudgetKind = "chat" | "image";

/**
 * Creates a server-wide counter of requests per UTC day. A limit of 0 means no limit.
 */
export function createDailyBudget(
  limits: Record<BudgetKind, number>,
  now: () => Date = () => new Date(),
) {
  let day = "";
  const used: Record<BudgetKind, number> = { chat: 0, image: 0 };

  return {
    /** Middleware that counts one request, or rejects it when today's budget is spent. */
    take(kind: BudgetKind): RequestHandler {
      return (_req, _res, next) => {
        const today = now().toISOString().slice(0, 10);
        if (today !== day) {
          day = today;
          used.chat = 0;
          used.image = 0;
        }
        const limit = limits[kind];
        if (limit && used[kind] >= limit)
          return next(
            new AppError(
              429,
              "daily_limit",
              `Today's demo limit for ${kind === "chat" ? "messages" : "images"} is reached. It resets at midnight UTC.`,
            ),
          );
        used[kind] += 1;
        next();
      };
    },
  };
}
