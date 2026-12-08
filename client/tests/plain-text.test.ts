/**
 * PinLoft: plain text tests.
 *
 * The wall shows replies as plain words; Markdown marks must go and every word must stay.
 */

import { describe, expect, it } from "vitest";
import { plainText } from "../src/lib/plain-text.ts";

describe("plainText", () => {
  it("removes headings, emphasis, links, quotes, and list markers", () => {
    const markdown = [
      "## Plan",
      "",
      "Use **REST** for _simple_ reads; see [the guide](https://example.com).",
      "> Keep it small.",
      "- First step",
      "2. Second step",
    ].join("\n");
    expect(plainText(markdown)).toBe(
      [
        "Plan",
        "Use REST for simple reads; see the guide.",
        "Keep it small.",
        "First step",
        "Second step",
      ].join("\n"),
    );
  });

  it("keeps code but drops its fences and backticks", () => {
    expect(plainText("Run `npm test`:\n\n```bash\nnpm test\n```")).toBe(
      "Run npm test:\nnpm test",
    );
  });

  it("reads a table row by row", () => {
    const table = "| Step | Where |\n| --- | :---: |\n| 1 | Browser |";
    expect(plainText(table)).toBe("Step, Where\n1, Browser");
  });

  it("leaves snake_case and multiplication alone", () => {
    expect(plainText("Set user_id to 2 * 3 * 4.")).toBe(
      "Set user_id to 2 * 3 * 4.",
    );
  });
});
