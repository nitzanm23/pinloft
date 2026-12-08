/**
 * PinLoft: provider factory.
 *
 * Creates the provider named by AI_PROVIDER from the server configuration.
 */

import type { Config } from "../config.ts";
import { createCloudflareProvider } from "./cloudflare.ts";
import { createHuggingFaceProvider } from "./huggingface.ts";
import { createMockProvider } from "./mock.ts";
import type { AiProvider } from "./types.ts";

export type { AiProvider } from "./types.ts";

/**
 * Creates the configured AI provider.
 */
export function createProvider(config: Config): AiProvider {
  switch (config.provider.id) {
    case "cloudflare":
      return createCloudflareProvider(config.provider.cloudflare);
    case "huggingface":
      return createHuggingFaceProvider(config.provider.huggingface);
    case "mock":
      return createMockProvider();
  }
}
