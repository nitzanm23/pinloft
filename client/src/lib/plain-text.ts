/**
 * PinLoft: plain text.
 *
 * A reply's Markdown read as plain words, for the short notes on the wall where headings, list
 * markers, and code fences would only add noise. Not a Markdown parser: it removes the marks a
 * reader would notice and keeps every word. Line patterns use [ \t], never \s, so they cannot
 * reach across a line break.
 */

/**
 * Returns the text of Markdown without its formatting marks.
 */
export function plainText(markdown: string): string {
  return markdown
    .replace(/^[ \t]*```.*$/gm, "") // code fences (the code itself stays)
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1") // images: their alt text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1") // links: their text
    .replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, "") // heading marks
    .replace(/^[ \t]{0,3}>[ \t]?/gm, "") // quote marks
    .replace(/^[ \t]*(?:[-*+]|\d+[.)])[ \t]+/gm, "") // list markers
    .replace(/^[ \t]*\|?(?:[ \t]*:?-{3,}:?[ \t]*\|?)+[ \t]*$/gm, "") // table rules
    .replace(/^[ \t]*\|(.*)\|[ \t]*$/gm, (_, row: string) =>
      row
        .split("|")
        .map((cell) => cell.trim())
        .filter(Boolean)
        .join(", "),
    ) // table rows: their cells, in order
    .replace(/(\*\*|__)(?=\S)(.+?)(?<=\S)\1/g, "$2") // bold
    .replace(/(^|[^\w*])[*_](?=\S)([^*_\n]+?)(?<=\S)[*_](?=[^\w*]|$)/gm, "$1$2") // italics
    .replace(/`([^`\n]+)`/g, "$1") // inline code
    .replace(/\n{2,}/g, "\n") // the wall is short: blank lines between blocks go
    .trim();
}
