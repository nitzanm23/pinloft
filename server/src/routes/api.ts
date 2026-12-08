/**
 * PinLoft: API routes.
 *
 * The whole API in one place: each endpoint with the middleware that guards it, in order, and the
 * controller that answers it. Generation requests pass four gates before reaching a provider: the
 * per-address rate limit, the shared schema, the model check, and the server's daily budget.
 */

import { Router } from "express";
import { chatRequestSchema, imageRequestSchema } from "@pinloft/shared";
import type { Config } from "../config.ts";
import { createChatController } from "../controllers/chat.ts";
import { createImageController } from "../controllers/images.ts";
import { createSystemController } from "../controllers/system.ts";
import { rateLimits, type createDailyBudget } from "../middleware/limits.ts";
import { offeredModel } from "../middleware/models.ts";
import { validateBody } from "../middleware/validate.ts";
import type { AiProvider } from "../providers/index.ts";

interface ApiDependencies {
  config: Config;
  provider: AiProvider;
  budget: ReturnType<typeof createDailyBudget>;
}

/**
 * Creates the router mounted at /api.
 */
export function apiRoutes({
  config,
  provider,
  budget,
}: ApiDependencies): Router {
  const router = Router();
  const system = createSystemController(config);
  const chat = createChatController(config, provider);
  const images = createImageController(config, provider);

  router.get("/health", system.health);
  router.get("/config", system.configuration);

  router.post(
    "/chat",
    rateLimits.chat(),
    validateBody(chatRequestSchema),
    offeredModel(config.chatModels),
    budget.take("chat"),
    chat.stream,
  );

  router.post(
    "/images",
    rateLimits.image(),
    validateBody(imageRequestSchema),
    offeredModel(config.imageModels),
    budget.take("image"),
    images.generate,
  );

  return router;
}
