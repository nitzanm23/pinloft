/**
 * PinLoft: Vite config.
 *
 * DEPLOY_BASE sets the base path, such as /pinloft/ on GitHub Pages. In development, requests to
 * /api go to the local server, so the browser only ever talks to one origin. The build adds the
 * Content-Security-Policy, which lets the page talk to the API at VITE_API_URL and nowhere else.
 */

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";
import { defineConfig, loadEnv, type Plugin } from "vite";

// --- Content-Security-Policy ---
/**
 * What the page may load: its own files, and replies from the API. Images may also be data: and
 * blob: URLs, for the pictures kept in IndexedDB, and Vite inlines the smallest fonts as data:
 * URLs. The plugin adds the API's origin to connect-src and any inline script's hash to
 * script-src.
 */
const POLICY: Record<string, string[]> = {
  "default-src": ["'self'"],
  "script-src": ["'self'"],
  "style-src": ["'self'", "'unsafe-inline'"],
  "img-src": ["'self'", "data:", "blob:"],
  "font-src": ["'self'", "data:"],
  "connect-src": ["'self'"],
  "manifest-src": ["'self'"],
  "object-src": ["'none'"],
  "base-uri": ["'self'"],
  "form-action": ["'self'"],
};

/**
 * Adds the policy as a meta tag to the built page. `api` is VITE_API_URL: when it is a full
 * address, its origin joins connect-src (a path like /api is the page's own origin). Inline
 * scripts are allowed by their SHA-256 hashes, so changing one cannot break the page. Only in the
 * build: the dev server injects scripts of its own for live reload.
 */
function contentSecurityPolicy(api: string | undefined): Plugin {
  const apiOrigin =
    api && /^https?:\/\//.test(api) ? new URL(api).origin : null;
  return {
    name: "content-security-policy",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html) {
        const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
          ([, code]) =>
            `'sha256-${createHash("sha256").update(code!).digest("base64")}'`,
        );
        const policy = Object.entries({
          ...POLICY,
          "script-src": [...POLICY["script-src"]!, ...hashes],
          "connect-src": [
            ...POLICY["connect-src"]!,
            ...(apiOrigin ? [apiOrigin] : []),
          ],
        })
          .map(([name, sources]) => [name, ...sources].join(" "))
          .join("; ");
        return html.replace(
          '<meta charset="UTF-8" />',
          `$&\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`,
        );
      },
    },
  };
}

export default defineConfig(({ mode }) => {
  // VITE_API_URL comes from the environment in CI, or from a .env file.
  const env = loadEnv(mode, process.cwd(), "VITE_");
  return {
    base: process.env.DEPLOY_BASE || "/",
    plugins: [react(), tailwindcss(), contentSecurityPolicy(env.VITE_API_URL)],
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
  };
});
