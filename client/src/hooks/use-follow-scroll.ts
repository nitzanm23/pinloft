/**
 * PinLoft: follow-scroll hook.
 *
 * Keeps the messages at their bottom while a reply streams in, as long as the reader is there.
 * Scrolling up to read stops the following; `follow()` brings it back.
 */

import { useEffect, useRef, useState, type UIEvent } from "react";
import type {
  ActiveGeneration,
  GenerationFailure,
} from "../state/generation.ts";

/** How close to the bottom, in pixels, still counts as reading the latest. */
const NEAR_BOTTOM = 80;

/** What the list shows: a new message, a streamed piece, or a failure scrolls it down. */
interface Shown {
  count: number;
  writing: ActiveGeneration | null;
  failure: GenerationFailure | null;
}

/**
 * Returns the scroller's ref and scroll handler, whether it is following, and a way to follow
 * again.
 */
export function useFollowScroll({ count, writing, failure }: Shown) {
  const scroller = useRef<HTMLDivElement>(null);
  const [following, setFollowing] = useState(true);

  useEffect(() => {
    // An empty conversation stays at the top, where its invitation starts.
    if (!following || (!count && !writing)) return;
    const element = scroller.current;
    element?.scrollTo({ top: element.scrollHeight });
  }, [following, count, writing, failure]);

  const onScroll = (event: UIEvent<HTMLDivElement>) => {
    const element = event.currentTarget;
    setFollowing(
      element.scrollHeight - element.scrollTop - element.clientHeight <
        NEAR_BOTTOM,
    );
  };

  return { scroller, onScroll, following, follow: () => setFollowing(true) };
}
