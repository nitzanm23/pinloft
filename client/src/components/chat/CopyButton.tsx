/**
 * PinLoft: copy button.
 *
 * Copies text to the clipboard and confirms it for two seconds, in words a screen reader announces.
 */

import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface CopyButtonProps {
  text: string;
  label: string;
  className?: string;
}

/**
 * A small "Copy" button with a confirmation.
 */
export function CopyButton({ text, label, className }: CopyButtonProps) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <button
      type="button"
      aria-label={state === "copied" ? "Copied" : label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setState("copied");
        } catch {
          setState("failed");
        }
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setState("idle"), 2000);
      }}
      className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2 text-sm text-muted transition-colors hover:bg-ink/5 hover:text-ink dark:hover:bg-white/5 ${className ?? ""}`}
    >
      {state === "copied" ? (
        <Check size={15} aria-hidden="true" />
      ) : (
        <Copy size={15} aria-hidden="true" />
      )}
      <span aria-live="polite">
        {state === "copied"
          ? "Copied"
          : state === "failed"
            ? "Copy blocked"
            : "Copy"}
      </span>
    </button>
  );
}
