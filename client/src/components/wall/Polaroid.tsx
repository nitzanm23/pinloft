/**
 * PinLoft: polaroid.
 *
 * A generated picture in an instant-photo frame, its prompt handwritten below. Used in the
 * conversation and on the wall. A picture that has just arrived develops on screen.
 */

import clsx from "clsx";
import { ImageOff } from "lucide-react";
import type { ReactNode } from "react";
import type { ImageState } from "../../hooks/use-image-url.ts";

interface PolaroidProps {
  image: ImageState;
  prompt: string;
  /** Plays the develop animation. Only for a picture that has just arrived. */
  develop?: boolean;
  /** Something pinned on top, such as the pushpin. */
  children?: ReactNode;
  className?: string;
}

/**
 * The framed picture with its caption.
 */
export function Polaroid({
  image,
  prompt,
  develop,
  children,
  className,
}: PolaroidProps) {
  return (
    <figure className={clsx("paper relative p-2.5 pb-0", className)}>
      {children}
      <div className="aspect-square overflow-hidden bg-[#2b302d]">
        {image.status === "ready" && (
          <img
            src={image.url}
            alt={`Generated image: ${prompt}`}
            width={1024}
            height={1024}
            className={clsx("size-full object-cover", develop && "develop")}
          />
        )}
        {image.status === "missing" && (
          <p className="flex size-full flex-col items-center justify-center gap-2 p-4 text-center text-sm text-white/75">
            <ImageOff size={20} aria-hidden="true" />
            No longer stored in this browser
          </p>
        )}
      </div>
      {/* The clamp sits on the inner span so the padding below cannot show a cut third line. */}
      <figcaption className="px-1 pt-2 pb-2.5 font-hand text-[1.2rem] leading-tight">
        <span className="line-clamp-2">{prompt}</span>
      </figcaption>
    </figure>
  );
}
