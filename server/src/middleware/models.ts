/**
 * PinLoft: model check.
 *
 * A request may name a model, but only one the server offers. Any other is refused before the
 * provider is called. A request without a model gets the first one listed, the default.
 */

import type { RequestHandler } from "express";
import type { ModelOption } from "@pinloft/shared";
import { AppError } from "../errors.ts";

/**
 * Finds a model the server offers. A missing id selects the default.
 */
export function findModel(
  requested: string | undefined,
  models: ModelOption[],
) {
  return requested ? models.find((model) => model.id === requested) : models[0];
}

/**
 * Creates middleware that refuses a model the server does not offer. Runs after validation.
 */
export function offeredModel(models: ModelOption[]): RequestHandler {
  return (req, _res, next) => {
    const { model } = req.body as { model?: string };
    if (findModel(model, models)) return next();
    next(
      new AppError(
        400,
        "invalid_request",
        "This server does not offer that model.",
      ),
    );
  };
}
