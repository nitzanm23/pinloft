/**
 * PinLoft: conversation header.
 *
 * The menu button on narrow screens, the conversation's title (renamed in place), and its
 * actions: export as Markdown and delete.
 */

import { Download, Menu, PenLine, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Conversation } from "../../state/model.ts";
import { useUi } from "../../state/ui.ts";
import { IconButton } from "../ui/Button.tsx";

interface ConversationHeaderProps {
  conversation: Conversation | undefined;
  onRename: (title: string) => void;
  onExport: () => void;
  onDelete: () => void;
}

/**
 * The bar above the conversation.
 */
export function ConversationHeader({
  conversation,
  onRename,
  onExport,
  onDelete,
}: ConversationHeaderProps) {
  const openDrawer = useUi((state) => state.setDrawerOpen);
  const [editing, setEditing] = useState(false);
  const titleInput = useRef<HTMLInputElement>(null);

  // Rename was just pressed: move focus to the title and select it, ready to retype.
  useEffect(() => {
    if (editing) titleInput.current?.select();
  }, [editing]);

  return (
    <header className="flex h-16 shrink-0 items-center gap-1 border-b border-line px-2 sm:px-4">
      <IconButton
        label="Open conversations"
        onClick={() => openDrawer(true)}
        className="lg:hidden"
      >
        <Menu size={21} aria-hidden="true" />
      </IconButton>

      <div className="min-w-0 flex-1 px-1">
        {editing && conversation ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const title = new FormData(event.currentTarget).get("title");
              if (typeof title === "string") onRename(title);
              setEditing(false);
            }}
          >
            <label htmlFor="conversation-title" className="sr-only">
              Conversation title
            </label>
            <input
              id="conversation-title"
              name="title"
              defaultValue={conversation.title}
              maxLength={120}
              ref={titleInput}
              autoComplete="off"
              onBlur={(event) => event.currentTarget.form?.requestSubmit()}
              onKeyDown={(event) => event.key === "Escape" && setEditing(false)}
              className="h-10 w-full rounded-lg border border-accent bg-raised px-3 text-lg font-semibold"
            />
          </form>
        ) : (
          <h1 className="truncate text-lg font-semibold">
            {conversation?.title ?? "New conversation"}
          </h1>
        )}
      </div>

      {conversation && !editing && (
        <div className="flex items-center">
          <IconButton label="Rename" onClick={() => setEditing(true)}>
            <PenLine size={18} aria-hidden="true" />
          </IconButton>
          <IconButton label="Export as Markdown" onClick={onExport}>
            <Download size={18} aria-hidden="true" />
          </IconButton>
          <IconButton label="Delete conversation" onClick={onDelete}>
            <Trash2 size={18} aria-hidden="true" />
          </IconButton>
        </div>
      )}
    </header>
  );
}
