/**
 * PinLoft: API errors.
 *
 * Every failure leaves the server as { error: { code, message } } with a fitting status. Provider
 * failures are translated here: the browser learns what happened and what to do, never the
 * provider's raw response, its URL, or anything about the key.
 */

import type { ErrorCode } from "@pinloft/shared";

/** An error that is safe to show to the user, with the HTTP status it is sent with. */
export class AppError extends Error {
  readonly status: number;
  readonly code: ErrorCode;

  constructor(status: number, code: ErrorCode, message: string) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
  }
}

/** A failed call to the AI provider: its HTTP status (0 when no response came) and its message. */
export class ProviderError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ProviderError";
    this.status = status;
  }
}

/**
 * Turns anything thrown while calling a provider into an AppError the user can act on.
 */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (
    error instanceof Error &&
    (error.name === "TimeoutError" || error.name === "AbortError")
  )
    return new AppError(
      504,
      "provider_timeout",
      "The AI provider took too long to answer. Try again, or pick a faster model.",
    );
  if (error instanceof ProviderError) return fromProviderStatus(error.status);
  return new AppError(
    500,
    "internal_error",
    "Something went wrong on the server. Try again in a moment.",
  );
}

// --- Provider statuses ---
function fromProviderStatus(status: number): AppError {
  if (status === 401 || status === 403)
    return new AppError(
      503,
      "provider_auth",
      "The server's AI provider key was rejected. The site owner needs to update it.",
    );
  if (status === 402)
    return new AppError(
      503,
      "provider_quota",
      "The AI provider's usage allowance is used up for now. Try again later.",
    );
  if (status === 429)
    return new AppError(
      429,
      "provider_busy",
      "The AI provider is busy or today's free allowance is used up. Try again in a minute.",
    );
  if (status === 400 || status === 404 || status === 422)
    return new AppError(
      502,
      "model_unavailable",
      "This model is not available right now. Choose another model and try again.",
    );
  return new AppError(
    502,
    "provider_error",
    "The AI provider could not complete the request. Try again in a moment.",
  );
}
