/**
 * PinLoft: selection hook.
 *
 * The text the user has selected inside an element, kept current as the selection changes. A
 * reply uses it to offer "Pin selection" while part of it is selected.
 */

import { useEffect, useState, type RefObject } from "react";

/**
 * Returns the selected text when the whole selection lies inside the element, otherwise "".
 */
export function useSelectionWithin(
  element: RefObject<HTMLElement | null>,
): string {
  const [text, setText] = useState("");

  useEffect(() => {
    const update = () => {
      const selection = document.getSelection();
      const root = element.current;
      const inside =
        root &&
        selection &&
        !selection.isCollapsed &&
        root.contains(selection.anchorNode) &&
        root.contains(selection.focusNode);
      setText(inside ? selection.toString().trim() : "");
    };
    document.addEventListener("selectionchange", update);
    return () => document.removeEventListener("selectionchange", update);
  }, [element]);

  return text;
}
