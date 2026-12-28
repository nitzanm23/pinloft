/**
 * PinLoft: dialogs.
 *
 * Built on the native <dialog> element, which traps focus, closes with Escape, and returns focus
 * to the button that opened it. Dialog is the general shell. ConfirmDialog asks before something
 * that cannot be undone.
 */

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { Button, IconButton } from "./Button.tsx";

interface DialogProps {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  width?: "sm" | "md";
}

/**
 * A modal dialog with a title and a close button.
 */
export function Dialog({
  open,
  title,
  description,
  onClose,
  children,
  width = "md",
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    // A click on the backdrop lands on the dialog itself. Keyboard users close it with Escape
    // (native), so the click only adds a way for the mouse.
    // eslint-disable-next-line jsx-a11y-x/click-events-have-key-events, jsx-a11y-x/no-noninteractive-element-interactions
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      aria-describedby={description ? `${id}-description` : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      className={`m-auto max-h-[min(90dvh,760px)] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl border border-line bg-panel p-0 text-ink shadow-2xl ${width === "sm" ? "max-w-md" : "max-w-xl"}`}
    >
      {open && (
        <div className="p-6">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <h2 id={`${id}-title`} className="text-lg font-semibold">
                {title}
              </h2>
              {description && (
                <p
                  id={`${id}-description`}
                  className="mt-1 text-[0.95rem] text-muted"
                >
                  {description}
                </p>
              )}
            </div>
            <IconButton label="Close" onClick={onClose} className="-mt-2 -mr-2">
              <X size={18} aria-hidden="true" />
            </IconButton>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}

/**
 * Asks before an action that cannot be undone. Cancel has focus first, so Enter is safe.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  return (
    <Dialog
      open={open}
      title={title}
      description={description}
      onClose={onClose}
      width="sm"
    >
      <div className="flex justify-end gap-2">
        {/* autofocus is how HTML picks a dialog's first focus. Cancel is the safe choice. */}
        {/* eslint-disable-next-line jsx-a11y-x/no-autofocus */}
        <Button autoFocus onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="danger"
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}
