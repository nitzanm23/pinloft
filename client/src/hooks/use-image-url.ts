/**
 * PinLoft: image URL hook.
 *
 * Reads a generated picture from the image store and gives it a temporary object URL for <img>,
 * released when the message leaves the screen.
 */

import { useEffect, useState } from "react";
import { loadImage } from "../lib/image-store.ts";

export type ImageState =
  | { status: "loading" }
  | { status: "ready"; url: string; blob: Blob }
  | { status: "missing" };

/**
 * Returns the stored image for an id, as it loads.
 */
export function useImageUrl(id: string): ImageState {
  const [state, setState] = useState<ImageState>({ status: "loading" });

  useEffect(() => {
    let url: string | undefined;
    let cancelled = false;
    loadImage(id)
      .then((blob) => {
        if (cancelled) return;
        if (!blob) return setState({ status: "missing" });
        url = URL.createObjectURL(blob);
        setState({ status: "ready", url, blob });
      })
      .catch(() => !cancelled && setState({ status: "missing" }));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);

  return state;
}
