/**
 * PinLoft: server configuration.
 *
 * Reads the environment once at startup and validates it with Zod. A missing key for the chosen
 * provider stops the server with a message that names the variable, instead of failing later on
 * the first request.
 */

import { z } from "zod";
import type { ModelOption, ProviderId } from "@pinloft/shared";

// --- Default models ---
// Every model is configurable (CHAT_MODELS, IMAGE_MODELS). The first one listed is the default.
const defaults: Record<
  ProviderId,
  { chat: ModelOption[]; image: ModelOption[] }
> = {
  cloudflare: {
    chat: [
      { id: "@cf/google/gemma-4-26b-a4b-it", label: "Gemma 4 26B" },
      {
        id: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        label: "Llama 3.3 70B",
      },
      { id: "@cf/openai/gpt-oss-20b", label: "GPT-OSS 20B" },
      { id: "@cf/qwen/qwen3-30b-a3b-fp8", label: "Qwen3 30B" },
    ],
    image: [
      { id: "@cf/black-forest-labs/flux-1-schnell", label: "FLUX.1 schnell" },
    ],
  },
  huggingface: {
    chat: [
      { id: "openai/gpt-oss-120b", label: "GPT-OSS 120B" },
      { id: "meta-llama/Llama-3.3-70B-Instruct", label: "Llama 3.3 70B" },
      { id: "Qwen/Qwen3-30B-A3B-Instruct-2507", label: "Qwen3 30B" },
    ],
    image: [
      { id: "black-forest-labs/FLUX.1-schnell", label: "FLUX.1 schnell" },
      {
        id: "stabilityai/stable-diffusion-xl-base-1.0",
        label: "Stable Diffusion XL",
      },
    ],
  },
  mock: {
    chat: [{ id: "mock/echo", label: "Mock writer" }],
    image: [{ id: "mock/pattern", label: "Mock painter" }],
  },
};

export const providerLabels: Record<ProviderId, string> = {
  cloudflare: "Cloudflare Workers AI",
  huggingface: "Hugging Face",
  mock: "Mock provider",
};

// --- Environment ---
const list = z
  .string()
  .optional()
  .transform((value) =>
    (value ?? "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  );

const whole = (fallback: number) =>
  z.coerce.number().int().min(0).default(fallback);

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "production", "test"])
      .default("development"),
    PORT: z.coerce.number().int().min(0).max(65_535).default(3001),
    CLIENT_ORIGIN: list,
    TRUST_PROXY: whole(0),
    AI_PROVIDER: z.enum(["cloudflare", "huggingface", "mock"]).default("mock"),
    CLOUDFLARE_ACCOUNT_ID: z.string().trim().optional(),
    CLOUDFLARE_API_TOKEN: z.string().trim().optional(),
    HF_TOKEN: z.string().trim().optional(),
    HF_IMAGE_PROVIDER: z.string().trim().default("auto"),
    CHAT_MODELS: list,
    IMAGE_MODELS: list,
    DAILY_CHAT_LIMIT: whole(400),
    DAILY_IMAGE_LIMIT: whole(60),
  })
  .superRefine((env, context) => {
    const missing = (name: string) =>
      context.addIssue({
        code: "custom",
        path: [name],
        message: `${name} is required when AI_PROVIDER is ${env.AI_PROVIDER}`,
      });
    if (env.AI_PROVIDER === "cloudflare") {
      if (!env.CLOUDFLARE_ACCOUNT_ID) missing("CLOUDFLARE_ACCOUNT_ID");
      if (!env.CLOUDFLARE_API_TOKEN) missing("CLOUDFLARE_API_TOKEN");
    }
    if (env.AI_PROVIDER === "huggingface" && !env.HF_TOKEN) missing("HF_TOKEN");
  });

// --- Config ---
export interface Config {
  env: "development" | "production" | "test";
  port: number;
  /** Browser origins allowed to call the API. */
  clientOrigins: string[];
  /**
   * Proxy hops in front of the server (1 on Render), so rate limits see the real client address.
   */
  trustProxy: number;
  provider: {
    id: ProviderId;
    label: string;
    cloudflare: { accountId: string; apiToken: string };
    huggingface: { token: string; imageProvider: string };
  };
  chatModels: ModelOption[];
  imageModels: ModelOption[];
  /** Requests allowed per UTC day for the whole server; 0 turns a limit off. */
  dailyLimits: { chat: number; image: number };
}

/**
 * Builds the server configuration from environment variables, or throws an error that lists every
 * problem found.
 */
export function loadConfig(source: NodeJS.ProcessEnv = process.env): Config {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `  - ${issue.message}`);
    throw new Error(`Invalid server environment:\n${problems.join("\n")}`);
  }
  const env = parsed.data;
  const provider = env.AI_PROVIDER;
  const devOrigins = ["http://localhost:5173", "http://localhost:4173"];

  return {
    env: env.NODE_ENV,
    port: env.PORT,
    clientOrigins: env.CLIENT_ORIGIN.length
      ? env.CLIENT_ORIGIN
      : env.NODE_ENV === "production"
        ? []
        : devOrigins,
    trustProxy: env.TRUST_PROXY,
    provider: {
      id: provider,
      label: providerLabels[provider],
      cloudflare: {
        accountId: env.CLOUDFLARE_ACCOUNT_ID ?? "",
        apiToken: env.CLOUDFLARE_API_TOKEN ?? "",
      },
      huggingface: {
        token: env.HF_TOKEN ?? "",
        imageProvider: env.HF_IMAGE_PROVIDER,
      },
    },
    chatModels: models(env.CHAT_MODELS, defaults[provider].chat),
    imageModels: models(env.IMAGE_MODELS, defaults[provider].image),
    dailyLimits: { chat: env.DAILY_CHAT_LIMIT, image: env.DAILY_IMAGE_LIMIT },
  };
}

// --- Helpers ---
/** Models from the environment keep a known label, or are named after the last part of their id. */
function models(ids: string[], known: ModelOption[]): ModelOption[] {
  if (!ids.length) return known;
  return ids.map(
    (id) =>
      known.find((model) => model.id === id) ?? {
        id,
        label: id.split("/").pop() || id,
      },
  );
}
