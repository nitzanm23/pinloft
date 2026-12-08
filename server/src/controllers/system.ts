/**
 * PinLoft: system controller.
 *
 * The health check, which answers as soon as the server runs (the client polls it to wake a
 * sleeping free instance), and the configuration: the provider and the models the client may offer.
 */

import type { RequestHandler } from "express";
import type { ConfigResponse } from "@pinloft/shared";
import type { Config } from "../config.ts";

/**
 * Creates the handlers for GET /api/health and GET /api/config.
 */
export function createSystemController(config: Config) {
  const body: ConfigResponse = {
    provider: { id: config.provider.id, label: config.provider.label },
    chat: { models: config.chatModels, defaultModel: config.chatModels[0]!.id },
    image: {
      models: config.imageModels,
      defaultModel: config.imageModels[0]!.id,
    },
  };

  const health: RequestHandler = (_req, res) => {
    res.set("Cache-Control", "no-store").json({ status: "ok" });
  };

  const configuration: RequestHandler = (_req, res) => {
    res.set("Cache-Control", "no-cache").json(body);
  };

  return { health, configuration };
}
