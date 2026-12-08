/**
 * PinLoft: Vite config.
 *
 * DEPLOY_BASE sets the base path, such as /pinloft/ on GitHub Pages. In development, requests to
 * /api go to the local server, so the browser only ever talks to one origin.
 */

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: process.env.DEPLOY_BASE || "/",
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      "/api": process.env.API_PROXY_TARGET || "http://localhost:3001",
    },
  },
  preview: {
    port: 4173,
  },
  build: {
    target: "es2022",
    sourcemap: false,
  },
});
