/**
 * PinLoft: test config.
 *
 * One Vitest run covers the three workspaces. Shared and server tests run in Node. Client tests run
 * in a simulated browser (happy-dom) with the client's Vite config, so imports resolve as in the
 * app.
 */

import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "shared",
          root: "./shared",
          include: ["tests/**/*.test.ts"],
          environment: "node",
        },
      },
      {
        test: {
          name: "server",
          root: "./server",
          include: ["tests/**/*.test.ts"],
          environment: "node",
          restoreMocks: true,
        },
      },
      {
        extends: "./client/vite.config.ts",
        test: {
          name: "client",
          root: "./client",
          include: ["tests/**/*.test.{ts,tsx}"],
          environment: "happy-dom",
          restoreMocks: true,
          setupFiles: ["tests/setup.ts"],
        },
      },
    ],
  },
});
