/**
 * PinLoft: Hugging Face provider.
 *
 * Chat goes through the Hugging Face router's OpenAI-compatible endpoint. Images go through the
 * official Inference client, which finds a partner provider that serves the chosen model. Using it
 * needs a Hugging Face account with inference credits (PRO, or purchased credits).
 */

import {
  InferenceClient,
  InferenceClientHubApiError,
  InferenceClientInputError,
  InferenceClientProviderApiError,
  InferenceClientRoutingError,
} from "@huggingface/inference";
import { ProviderError } from "../errors.ts";
import { createOpenAiCompatibleChat } from "./openai-compatible.ts";
import { sniffImageType } from "./image-type.ts";
import type { AiProvider, GeneratedImage, ImageInput } from "./types.ts";

export interface HuggingFaceOptions {
  token: string;
  /** Which partner provider runs image models. "auto" lets Hugging Face choose. */
  imageProvider: string;
  fetch?: typeof fetch;
}

/**
 * Creates the Hugging Face provider for one access token.
 */
export function createHuggingFaceProvider(
  options: HuggingFaceOptions,
): AiProvider {
  const client = new InferenceClient(options.token, { fetch: options.fetch });

  return {
    streamChat: createOpenAiCompatibleChat({
      baseUrl: "https://router.huggingface.co/v1",
      apiKey: options.token,
      fetch: options.fetch,
    }),

    async generateImage({
      model,
      prompt,
      signal,
    }: ImageInput): Promise<GeneratedImage> {
      let blob: Blob;
      try {
        blob = await client.textToImage(
          {
            provider: options.imageProvider,
            model,
            inputs: prompt,
            // Distilled "schnell" models need only a few steps. Full models need more.
            parameters: {
              num_inference_steps: /schnell/i.test(model) ? 4 : 28,
            },
          },
          { signal, outputType: "blob" },
        );
      } catch (error) {
        throw toProviderError(error);
      }
      const bytes = new Uint8Array(await blob.arrayBuffer());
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

// --- Errors ---
function toProviderError(error: unknown): unknown {
  if (
    error instanceof InferenceClientProviderApiError ||
    error instanceof InferenceClientHubApiError
  )
    return new ProviderError(error.httpResponse.status, "Image request failed");
  // No partner provider serves this model, or the model id is not valid.
  if (
    error instanceof InferenceClientRoutingError ||
    error instanceof InferenceClientInputError
  )
    return new ProviderError(
      404,
      "This model is not available for image generation",
    );
  return error;
}
