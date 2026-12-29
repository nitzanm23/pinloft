/**
 * PinLoft: spotlight hook.
 *
 * A message chosen on the wall scrolls into view, takes the focus, and glows briefly.
 */

import { useEffect } from "react";

/** The message to show. A new object each time, so the same message can be shown again. */
export type Spot = { messageId: string } | null;

/** Brings the spot's message into view and plays its glow once. */
export function useSpotlight(spot: Spot): void {
  useEffect(() => {
    if (!spot) return;
    const element = document.getElementById(`m-${spot.messageId}`);
    if (!element) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    element.scrollIntoView({
      block: "center",
      behavior: still ? "auto" : "smooth",
    });
    element.focus({ preventScroll: true });
    element.classList.remove("spotlight");
    void element.offsetWidth; // restarts the animation when the same message is chosen again
    element.classList.add("spotlight");
    const done = () => element.classList.remove("spotlight");
    element.addEventListener("animationend", done, { once: true });
    return () => element.removeEventListener("animationend", done);
  }, [spot]);
}
