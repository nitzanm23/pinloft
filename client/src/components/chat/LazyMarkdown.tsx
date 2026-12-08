/**
 * PinLoft: lazy Markdown.
 *
 * The Markdown renderer is about a third of the app's code, and an empty conversation needs none of
 * it. It loads in the background once the page is idle; until it arrives, a reply shows as plain
 * text with its line breaks.
 */

import { lazy, Suspense } from "react";

const load = () => import("./Markdown.tsx");
const Markdown = lazy(load);

/**
 * Starts loading the renderer when the browser has a moment, so it is ready before the first reply.
 */
export function preloadMarkdown(): void {
  const start = () => void load();
  if ("requestIdleCallback" in window)
    requestIdleCallback(start, { timeout: 3000 });
  else setTimeout(start, 1500);
}

/**
 * A reply rendered from Markdown, or as plain text while the renderer loads.
 */
export function LazyMarkdown({ text }: { text: string }) {
  return (
    <Suspense fallback={<p className="whitespace-pre-wrap">{text}</p>}>
      <Markdown text={text} />
    </Suspense>
  );
}
