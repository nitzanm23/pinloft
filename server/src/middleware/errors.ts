/**
 * PinLoft: error responses.
 *
 * The last two middleware in the app: a JSON 404 for unknown paths, and the handler that turns any
 * error into the shared error shape. Unexpected errors are logged in full on the server and reach
 * the browser only as a generic message.
 */

import type { ErrorRequestHandler, RequestHandler } from "express";
import type { ApiError } from "@pinloft/shared";
import { AppError, toAppError } from "../errors.ts";

/** Answers any request no route matched. */
export const notFound: RequestHandler = (req, _res, next) =>
  next(
    new AppError(404, "not_found", `No endpoint at ${req.method} ${req.path}.`),
  );

/** Sends every error as { error: { code, message } }. */
export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  const appError = fromBodyParser(error) ?? toAppError(error);
  if (appError.status >= 500 && !(error instanceof AppError))
    console.error(error);
  const body: ApiError = {
    error: { code: appError.code, message: appError.message },
  };
  res.status(appError.status).json(body);
};

// --- Body parser errors ---
function fromBodyParser(error: { type?: string }): AppError | null {
  if (error.type === "entity.too.large")
    return new AppError(413, "payload_too_large", "The request is too large.");
  if (error.type === "entity.parse.failed")
    return new AppError(
      400,
      "invalid_request",
      "The request body is not valid JSON.",
    );
  return null;
}
