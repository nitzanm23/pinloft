/**
 * PinLoft: build check.
 *
 * Runs after "vite build" (npm run build) and fails the build if the app shell, brand assets,
 * icons, fonts, manifest, or sitemap are missing from dist/, or if an API key could have reached
 * the browser bundle.
 */

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";

/** @typedef {{ purpose?: string }} ManifestIcon */

// --- Static files ---
const required = [
  "index.html",
  "manifest.webmanifest",
  "favicon.svg",
  "favicon.ico",
  "apple-touch-icon.png",
  "web-app-manifest-192x192.png",
  "web-app-manifest-512x512.png",
  "web-app-manifest-maskable-512x512.png",
  "og-image.jpg",
  "sitemap.xml",
  "brand/logo.svg",
  "brand/logo-dark.svg",
  "brand/mark.svg",
];

for (const file of required)
  assert.ok(existsSync(`dist/${file}`), `Missing build asset: ${file}`);

// --- Install manifest and page head ---
const manifest = JSON.parse(readFileSync("dist/manifest.webmanifest", "utf8"));
assert.equal(
  manifest.display,
  "standalone",
  "The app must install as standalone",
);
assert.ok(
  manifest.icons.some(
    (/** @type {ManifestIcon} */ icon) => icon.purpose === "maskable",
  ),
  "The manifest needs a maskable icon",
);

const html = readFileSync("dist/index.html", "utf8");
assert.ok(html.includes("og:image"), "index.html lost its social preview");
assert.ok(
  html.includes("manifest.webmanifest"),
  "index.html lost its manifest link",
);
assert.ok(
  readFileSync("dist/sitemap.xml", "utf8").includes(
    "https://nitzanm23.github.io/pinloft/",
  ),
  "The sitemap must list the published address",
);

// --- Scripts ---
// Provider keys live on the server only. Their variable names must never appear in the bundle.
const assets = readdirSync("dist/assets");
for (const file of assets.filter((name) => name.endsWith(".js"))) {
  const code = readFileSync(`dist/assets/${file}`, "utf8");
  for (const secret of [
    /CLOUDFLARE_API_TOKEN/,
    /HF_TOKEN/,
    /hf_[A-Za-z0-9]{30,}/,
  ])
    assert.ok(
      !secret.test(code),
      `${secret} matches ${file}; keys must stay on the server`,
    );
}

// --- Fonts ---
// Instrument Sans, Literata, and Caveat (the polaroid captions) are bundled from Fontsource;
// without them the app falls back to system fonts.
for (const font of [
  "instrument-sans-latin-wght-",
  "literata-latin-wght-",
  "caveat-latin-wght-",
])
  assert.ok(
    assets.some((file) => file.startsWith(font) && file.endsWith(".woff2")),
    `A font is missing from the build: ${font}`,
  );

console.log(
  "Build verified: application shell, brand assets, icons, fonts, manifest, and sitemap.",
);
