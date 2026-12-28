/**
 * PinLoft: server entry.
 *
 * Reads server/.env when it exists, loads the configuration, creates the provider and the app, and
 * starts listening. On SIGTERM (sent by the host before a restart or redeploy) it stops accepting
 * connections and lets replies that are streaming finish for a few seconds before exiting.
 */

import { existsSync } from "node:fs";
import { join } from "node:path";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { createProvider } from "./providers/index.ts";

// --- Local settings ---
// Variables already set in the environment (as on a host) win over the file. Loaded here rather
// than with --env-file-if-exists, which stops Node 22's watch mode when the file is missing.
const envFile = join(import.meta.dirname, "..", ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

// --- Startup ---
let config;
try {
  config = loadConfig();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

const app = createApp({ config, provider: createProvider(config) });
const server = app.listen(config.port, () => {
  console.log(`PinLoft API listening on port ${config.port}`);
  console.log(`Provider: ${config.provider.label}`);
  console.log(
    `Chat models: ${config.chatModels.map((model) => model.id).join(", ")}`,
  );
  console.log(
    `Image models: ${config.imageModels.map((model) => model.id).join(", ")}`,
  );
  if (!config.clientOrigins.length)
    console.warn(
      "CLIENT_ORIGIN is not set: browsers on other origins cannot call the API.",
    );
});

// --- Shutdown ---
function shutdown(signal: string) {
  console.log(`${signal} received, closing the server`);
  server.close(() => process.exit(0));
  server.closeIdleConnections();
  // Streams still open after ten seconds are cut so the host can restart.
  setTimeout(() => process.exit(0), 10_000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
