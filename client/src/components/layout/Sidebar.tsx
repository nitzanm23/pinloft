/**
 * PinLoft: sidebar.
 *
 * The brand, a new-conversation button, search, the conversation list grouped by when each was
 * last used, and the server status. Beside the conversation on wide screens. In a drawer on narrow
 * ones.
 */

import clsx from "clsx";
import { Plus, Search, Settings, X } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { NavLink, useNavigate } from "react-router";
import { useConversations } from "../../state/conversations.ts";
import { personaTint } from "../../state/personas.ts";
import { useGeneration } from "../../state/generation.ts";
import type { Conversation } from "../../state/model.ts";
import { useUi } from "../../state/ui.ts";
import { Button, IconButton } from "../ui/Button.tsx";
import { ServerStatus } from "./ServerStatus.tsx";

interface SidebarProps {
  /** In the drawer: shows a close button and closes after choosing a conversation. */
  onClose?: () => void;
}

/**
 * The conversation sidebar.
 */
export function Sidebar({ onClose }: SidebarProps) {
  const conversations = useConversations((state) => state.conversations);
  const writingIn = useGeneration((state) => state.active?.conversationId);
  const openSettings = useUi((state) => state.setSettingsOpen);
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  // The sidebar can be on the page twice (beside the content and in the drawer), so ids are unique.
  const uid = useId();

  const groups = useMemo(
    () => groupByDate(filter(conversations, query)),
    [conversations, query],
  );

  return (
    <nav aria-label="Conversations" className="flex h-full flex-col bg-panel">
      {/* ========== BRAND ========== */}
      <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-3">
        <NavLink
          to="/"
          onClick={onClose}
          aria-label="PinLoft"
          className="flex items-center rounded-lg"
        >
          {/* The logo with dark lettering, or light lettering in the dark theme. */}
          <img
            src={`${import.meta.env.BASE_URL}brand/logo.svg`}
            width="123"
            height="30"
            alt=""
            className="h-[30px] w-auto dark:hidden"
          />
          <img
            src={`${import.meta.env.BASE_URL}brand/logo-dark.svg`}
            width="123"
            height="30"
            alt=""
            className="hidden h-[30px] w-auto dark:block"
          />
        </NavLink>
        {onClose && (
          <IconButton label="Close conversations" onClick={onClose}>
            <X size={20} aria-hidden="true" />
          </IconButton>
        )}
      </div>

      {/* ========== ACTIONS ========== */}
      <div className="space-y-3 px-4 pb-3">
        <Button
          variant="primary"
          className="w-full justify-start"
          onClick={() => {
            navigate("/");
            onClose?.();
          }}
        >
          <Plus size={18} aria-hidden="true" />
          New conversation
        </Button>
        <div className="relative">
          <Search
            size={16}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
          />
          <label htmlFor={`${uid}-search`} className="sr-only">
            Search conversations
          </label>
          <input
            id={`${uid}-search`}
            name="search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search conversations"
            autoComplete="off"
            className="h-9 w-full rounded-lg border border-line bg-raised pr-3 pl-9 text-sm placeholder:text-muted/80"
          />
        </div>
      </div>

      {/* ========== LIST ========== */}
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {!conversations.length && (
          <p className="px-3 py-2 text-sm text-muted">
            Your conversations will appear here. They are saved in this browser
            only.
          </p>
        )}
        {conversations.length > 0 && !groups.length && (
          <p className="px-3 py-2 text-sm text-muted">
            No conversation matches “{query.trim()}”.
          </p>
        )}
        {groups.map((group) => (
          <section
            key={group.label}
            aria-labelledby={`${uid}-${group.key}`}
            className="mt-2"
          >
            <h2
              id={`${uid}-${group.key}`}
              className="px-3 pt-2 pb-1 text-xs font-semibold text-muted"
            >
              {group.label}
            </h2>
            <ul>
              {group.items.map((conversation) => (
                <li key={conversation.id}>
                  <NavLink
                    to={`/c/${conversation.id}`}
                    onClick={onClose}
                    className={({ isActive }) =>
                      clsx(
                        "flex items-center gap-2 rounded-lg px-3 py-2 text-[0.95rem] transition-colors",
                        isActive
                          ? "bg-accent-soft font-medium text-ink"
                          : "text-ink/85 hover:bg-ink/5 dark:hover:bg-white/5",
                      )
                    }
                  >
                    {/* The persona's color, the same light its conversation is shown in. */}
                    <span
                      aria-hidden="true"
                      className={clsx(
                        "size-2 shrink-0 rounded-full bg-persona",
                        personaTint(conversation.personaId),
                      )}
                    />
                    <span className="min-w-0 flex-1 truncate">
                      {conversation.title}
                    </span>
                    {writingIn === conversation.id && (
                      <span className="caret shrink-0" title="Writing a reply">
                        <span className="sr-only">Writing a reply</span>
                      </span>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {/* ========== STATUS ========== */}
      <div className="flex items-center justify-between gap-2 border-t border-line px-4 py-2">
        <ServerStatus />
        <IconButton label="Settings" onClick={() => openSettings(true)}>
          <Settings size={19} aria-hidden="true" />
        </IconButton>
      </div>
    </nav>
  );
}

// --- Grouping ---
function filter(conversations: Conversation[], query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return conversations;
  return conversations.filter((conversation) => {
    const text =
      `${conversation.title} ${conversation.messages.map((m) => m.content).join(" ")}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

/** Groups conversations by when they were last used: today, the previous week, and earlier. */
export function groupByDate(conversations: Conversation[], now = new Date()) {
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  const weekAgo = startOfToday - 6 * 24 * 60 * 60 * 1000;
  const groups = [
    { key: "today", label: "Today", items: [] as Conversation[] },
    { key: "week", label: "Previous 7 days", items: [] as Conversation[] },
    { key: "older", label: "Earlier", items: [] as Conversation[] },
  ];
  for (const conversation of conversations) {
    const time = new Date(conversation.updatedAt).getTime();
    groups[time >= startOfToday ? 0 : time >= weekAgo ? 1 : 2]!.items.push(
      conversation,
    );
  }
  return groups.filter((group) => group.items.length);
}
