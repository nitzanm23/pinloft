/**
 * PinLoft: request validation.
 *
 * Checks a request body against a schema from the shared contract. A valid body replaces req.body
 * with the parsed value, so handlers only ever see data that passed; an invalid one is answered
 * with 400 and the first problem found.
 */

import type { RequestHandler } from "express";
import type { ZodType } from "zod";
import { AppError } from "../errors.ts";

/**
 * Creates middleware that validates req.body with the given schema.
 */
export function validateBody(schema: ZodType): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (result.success) {
      req.body = result.data;
      return next();
    }
    const issue = result.error.issues[0];
    const where = issue?.path.length ? `${issue.path.join(".")}: ` : "";
    next(
      new AppError(
        400,
        "invalid_request",
        `${where}${issue?.message ?? "Invalid request"}`,
      ),
    );
  };
}
