/**
 * PinLoft: chat controller.
 *
 * Asks the provider for a reply and streams it to the browser as Server-Sent Events: start, then
 * delta after delta, then done. Problems found before the first byte (a rejected key, a missing
 * model) become ordinary JSON errors with an HTTP status, through the error middleware. A failure
 * mid-reply arrives as a final error event, since the status is already sent.
 */

import type { RequestHandler } from "express";
import {
  MAX_OUTPUT_TOKENS,
  TEMPERATURE,
  formatSseData,
  type ChatRequest,
  type StreamEvent,
} from "@pinloft/shared";
import type { Config } from "../config.ts";
import { toAppError } from "../errors.ts";
import { requestSignal } from "../lib/request-signal.ts";
import { findModel } from "../middleware/models.ts";
import type { AiProvider } from "../providers/index.ts";

/** A reply may stream for up to two minutes. */
const CHAT_TIMEOUT_MS = 120_000;

/**
 * Creates the handler for POST /api/chat. The body has already been validated.
 */
export function createChatController(config: Config, provider: AiProvider) {
  const stream: RequestHandler = async (req, res) => {
    const body = req.body as ChatRequest;
    const model = findModel(body.model, config.chatModels)!.id;

    // The provider accepts or rejects the request before anything is streamed.
    const reply = await provider.streamChat({
      model,
      messages: body.messages,
      temperature: body.temperature ?? TEMPERATURE.default,
      maxTokens: MAX_OUTPUT_TOKENS,
      signal: requestSignal(res, CHAT_TIMEOUT_MS),
    });

    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      // Proxies such as nginx must pass each event on at once instead of buffering the reply.
      "X-Accel-Buffering": "no",
    });
    const send = (event: StreamEvent) => res.write(formatSseData(event));

    send({ type: "start", model });
    try {
      let reason: "stop" | "length" = "stop";
      for await (const chunk of reply) {
        if (chunk.type === "text") send({ type: "delta", text: chunk.text });
        else reason = chunk.reason;
      }
      send({ type: "done", finishReason: reason });
    } catch (error) {
      // A browser that left needs no answer. Anything else is told what went wrong.
      if (!res.destroyed) {
        const failure = toAppError(error);
        if (failure.code === "internal_error") console.error(error);
        send({ type: "error", code: failure.code, message: failure.message });
      }
    } finally {
      res.end();
    }
  };

  return { stream };
}
