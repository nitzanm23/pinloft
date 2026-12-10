/**
 * PinLoft: Cloudflare Workers AI provider.
 *
 * Chat goes through Workers AI's OpenAI-compatible endpoint. Images through its model-run endpoint,
 * which returns the picture as base64 inside Cloudflare's usual { success, result } envelope. The
 * free plan includes a daily allowance, so the live demo runs without a credit card.
 */

import { ProviderError } from "../errors.ts";
import { createOpenAiCompatibleChat } from "./openai-compatible.ts";
import { sniffImageType } from "./image-type.ts";
import type { AiProvider, GeneratedImage, ImageInput } from "./types.ts";

export interface CloudflareOptions {
  accountId: string;
  apiToken: string;
  fetch?: typeof fetch;
}

interface RunResponse {
  success?: boolean;
  result?: { image?: unknown };
}

/** FLUX.1 schnell is distilled for very few steps; 4 is Cloudflare's default and its sweet spot. */
const IMAGE_STEPS = 4;

/**
 * Creates the Cloudflare Workers AI provider for one account.
 */
export function createCloudflareProvider(
  options: CloudflareOptions,
): AiProvider {
  const request = options.fetch ?? fetch;
  const base = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(options.accountId)}/ai`;

  return {
    streamChat: createOpenAiCompatibleChat({
      baseUrl: `${base}/v1`,
      apiKey: options.apiToken,
      fetch: request,
    }),

    async generateImage({
      model,
      prompt,
      signal,
    }: ImageInput): Promise<GeneratedImage> {
      const response = await request(`${base}/run/${model}`, {
        method: "POST",
        signal,
        headers: {
          Authorization: `Bearer ${options.apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ prompt, steps: IMAGE_STEPS }),
      });
      if (!response.ok) {
        await response.body?.cancel().catch(() => {});
        throw new ProviderError(
          response.status,
          `Image request failed (${response.status})`,
        );
      }

      const body = (await response.json()) as RunResponse;
      const image = body.result?.image;
      if (body.success === false || typeof image !== "string" || !image)
        throw new ProviderError(502, "The provider returned no image");

      const bytes = Uint8Array.from(Buffer.from(image, "base64"));
      const mimeType = sniffImageType(bytes);
      if (!mimeType)
        throw new ProviderError(
          502,
          "The provider returned an unknown image format",
        );
      return { bytes, mimeType };
    },
  };
}
