/**
 * PinLoft: media query hook.
 *
 * Whether a CSS media query matches, kept in step as the window changes. Used where the layout
 * changes more than its looks: the studio shows the wall beside the conversation on wide screens
 * and as a tab on narrow ones, which changes the roles screen readers hear.
 */

import { useCallback, useSyncExternalStore } from "react";

/**
 * Returns true while the media query matches.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => matchMedia(query).matches);
}
