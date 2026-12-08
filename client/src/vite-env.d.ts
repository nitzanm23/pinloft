/**
 * PinLoft: build-time environment types.
 *
 * VITE_API_URL is the API's full address in production (set in CI); empty in development, where
 * Vite forwards /api to the local server.
 */

/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
