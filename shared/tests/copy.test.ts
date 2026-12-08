/**
 * PinLoft: copy tests.
 *
 * Text people read, in the app, the API's messages, and the READMEs, uses plain hyphens, never en or
 * em dashes. Number ranges are written with "to".
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "../..");

/** Every source file under a folder; hidden files such as .DS_Store are skipped. */
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name.startsWith(".")) return [];
    const path = join(dir, name);
    return statSync(path).isDirectory()
      ? files(path)
      : /\.(ts|tsx|css|html)$/.test(name)
        ? [path]
        : [];
  });
}

describe("copy", () => {
  const sources = [
    ...files(join(root, "client/src")),
    ...files(join(root, "server/src")),
    ...files(join(root, "shared/src")),
    join(root, "client/index.html"),
    ...[
      "README.md",
      "client/README.md",
      "server/README.md",
      "shared/README.md",
    ].map((file) => join(root, file)),
  ];

  it("uses plain hyphens in the app, the API messages, and the READMEs", () => {
    const offenders = sources
      .filter((path) => /[\u2013\u2014]/.test(readFileSync(path, "utf8")))
      .map((path) => path.slice(root.length + 1));
    expect(offenders).toEqual([]);
  });
});
