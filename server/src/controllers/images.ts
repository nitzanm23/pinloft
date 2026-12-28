/**
 * PinLoft: image controller.
 *
 * Generates one image with the provider and answers with the image bytes and their real type. The
 * model that drew it is named in the X-Model header.
 */

import type { RequestHandler } from "express";
import type { ImageRequest } from "@pinloft/shared";
import type { Config } from "../config.ts";
import { requestSignal } from "../lib/request-signal.ts";
import { findModel } from "../middleware/models.ts";
import type { AiProvider } from "../providers/index.ts";

/** Image models usually answer within seconds, but a cold one can take more than a minute. */
const IMAGE_TIMEOUT_MS = 100_000;

/**
 * Creates the handler for POST /api/images. The body has already been validated.
 */
export function createImageController(config: Config, provider: AiProvider) {
  const generate: RequestHandler = async (req, res) => {
    const body = req.body as ImageRequest;
    const model = findModel(body.model, config.imageModels)!.id;
    const image = await provider.generateImage({
      model,
      prompt: body.prompt.trim(),
      signal: requestSignal(res, IMAGE_TIMEOUT_MS),
    });
    res
      .status(200)
      .set({
        "Content-Type": image.mimeType,
        "Cache-Control": "no-store",
        "X-Model": model,
        // The bytes are only ever shown as an image, never run as a document.
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'",
      })
      .send(Buffer.from(image.bytes));
  };

  return { generate };
}
