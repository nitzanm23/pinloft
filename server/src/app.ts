/**
 * PinLoft: Express application.
 *
 * Builds the app from a configuration and a provider instead of reading globals, so the tests can
 * run the real middleware stack against a fake provider. Order matters: security headers and CORS
 * first, then body parsing and rate limits, then the routes, and the error handlers last.
 */

import cors from "cors";
import express from "express";
import helmet from "helmet";
import type { Config } from "./config.ts";
import { errorHandler, notFound } from "./middleware/errors.ts";
import { createDailyBudget, rateLimits } from "./middleware/limits.ts";
import { requestLog } from "./middleware/request-log.ts";
import type { AiProvider } from "./providers/index.ts";
import { apiRoutes } from "./routes/api.ts";

export interface AppOptions {
  config: Config;
  provider: AiProvider;
  now?: () => Date;
}

/**
 * Creates the PinLoft API application.
 */
export function createApp({
  config,
  provider,
  now,
}: AppOptions): express.Express {
  const app = express();
  const budget = createDailyBudget(config.dailyLimits, now);

  // --- Platform ---
  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxy);

  // --- Security ---
  // A JSON API consumed from another origin (GitHub Pages), so responses may be read cross-origin.
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.use(
    cors({
      origin: config.clientOrigins,
      methods: ["GET", "POST"],
      allowedHeaders: ["Content-Type"],
      exposedHeaders: ["X-Model"],
      maxAge: 600,
    }),
  );

  // --- Parsing and limits ---
  if (config.env !== "test") app.use(requestLog);
  app.use(express.json({ limit: "128kb" }));
  app.use("/api", rateLimits.api());

  // --- Routes ---
  app.use("/api", apiRoutes({ config, provider, budget }));

  // --- Errors ---
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
