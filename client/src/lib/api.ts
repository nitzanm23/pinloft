/**
 * PinLoft: API client.
 *
 * Every call to the server goes through here. Responses are checked against the shared schemas, and
 * every failure becomes an ApiError whose message the interface can show as it is.
 */

import {
  apiErrorSchema,
  configResponseSchema,
  healthResponseSchema,
  readSseData,
  streamEventSchema,
  type ChatRequest,
  type ConfigResponse,
  type ErrorCode,
  type ImageRequest,
  type StreamEvent,
} from "@pinloft/shared";

/** The API address: the full URL in production, /api in development (Vite forwards it). */
export const API_URL = (import.meta.env.VITE_API_URL || "/api").replace(
  /\/+$/,
  "",
);

export type ClientErrorCode = ErrorCode | "network" | "invalid_response";

/** A failed API call, with a message written for the user. */
export class ApiError extends Error {
  readonly code: ClientErrorCode;
  readonly status: number;

  constructor(code: ClientErrorCode, message: string, status = 0) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

// --- Requests ---
async function request(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, init);
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new ApiError(
      "network",
      "Can't reach the PinLoft server. Check your connection and try again.",
    );
  }
  if (!response.ok) throw await errorFrom(response);
  return response;
}

async function errorFrom(response: Response): Promise<ApiError> {
  const body = apiErrorSchema.safeParse(
    await response.json().catch(() => null),
  );
  if (body.success)
    return new ApiError(
      body.data.error.code,
      body.data.error.message,
      response.status,
    );
  return new ApiError(
    "invalid_response",
    `The server answered with an unexpected error (${response.status}). Try again in a moment.`,
    response.status,
  );
}

function postJson(path: string, body: unknown, signal: AbortSignal) {
  return request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
}

function invalid(): ApiError {
  return new ApiError(
    "invalid_response",
    "The server sent a reply this version of PinLoft does not understand. Reload the page.",
  );
}

// --- Endpoints ---
/**
 * Resolves when the server answers its health check.
 */
export async function checkHealth(signal: AbortSignal): Promise<void> {
  const response = await request("/health", { signal, cache: "no-store" });
  if (!healthResponseSchema.safeParse(await response.json()).success)
    throw invalid();
}

/**
 * Loads the provider and the models the server offers.
 */
export async function fetchConfig(
  signal?: AbortSignal,
): Promise<ConfigResponse> {
  const response = await request("/config", { signal });
  const config = configResponseSchema.safeParse(await response.json());
  if (!config.success) throw invalid();
  return config.data;
}

/**
 * Sends a conversation and yields the reply's events as they stream in.
 */
export async function* streamChat(
  body: ChatRequest,
  signal: AbortSignal,
): AsyncGenerator<StreamEvent> {
  const response = await postJson("/chat", body, signal);
  if (!response.body) throw invalid();
  for await (const data of readSseData(response.body)) {
    let json: unknown;
    try {
      json = JSON.parse(data);
    } catch {
      throw invalid();
    }
    const event = streamEventSchema.safeParse(json);
    if (!event.success) throw invalid();
    yield event.data;
  }
}

/**
 * Generates one image and returns it with the model that drew it.
 */
export async function generateImage(
  body: ImageRequest,
  signal: AbortSignal,
): Promise<{ blob: Blob; model: string }> {
  const response = await postJson("/images", body, signal);
  const blob = await response.blob();
  if (!blob.type.startsWith("image/") || blob.size === 0) throw invalid();
  return { blob, model: response.headers.get("X-Model") ?? body.model ?? "" };
}
