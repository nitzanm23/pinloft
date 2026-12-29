/**
 * PinLoft: conversation page.
 *
 * One conversation, or a new one at "/" that is created by its first message: the studio. The
 * messages scroll above the composer and follow a streaming reply while the reader is at the
 * bottom. Scrolling up to read stops the following, and a button brings it back. The wall of
 * pinned pictures and replies stands beside the conversation on wide screens and behind a tab on
 * narrow ones, and the whole studio takes on the light of the conversation's persona.
 */

import clsx from "clsx";
import { ArrowDown } from "lucide-react";
import { useRef, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router";
import { Composer } from "../components/chat/Composer.tsx";
import { ComposerNotice } from "../components/chat/ComposerNotice.tsx";
import { ConversationHeader } from "../components/chat/ConversationHeader.tsx";
import { MessageList } from "../components/chat/MessageList.tsx";
import { Credit } from "../components/layout/Credit.tsx";
import { Button } from "../components/ui/Button.tsx";
import { ConfirmDialog } from "../components/ui/Dialog.tsx";
import { Wall } from "../components/wall/Wall.tsx";
import { VIEW_IDS, ViewTabs, type View } from "../components/wall/ViewTabs.tsx";
import { useFollowScroll } from "../hooks/use-follow-scroll.ts";
import { useMediaQuery } from "../hooks/use-media-query.ts";
import { useSpotlight, type Spot } from "../hooks/use-spotlight.ts";
import { downloadText, exportFileName, toMarkdown } from "../lib/export.ts";
import { useConversations } from "../state/conversations.ts";
import { useGeneration } from "../state/generation.ts";
import {
  BUILT_IN_PERSONAS,
  findPersona,
  personaTint,
} from "../state/personas.ts";
import { useServer } from "../state/server.ts";
import { useSettings } from "../state/settings.ts";
import { useUi } from "../state/ui.ts";

/**
 * The page for "/" and "/c/:id". An unknown id returns to a new conversation.
 */
export default function ConversationPage() {
  const { id } = useParams();
  const exists = useConversations(
    (state) => !id || state.conversations.some((item) => item.id === id),
  );
  if (!exists) return <Navigate to="/" replace />;
  // A new key per conversation resets the draft and the scroll position.
  return <Conversation key={id ?? "new"} id={id ?? null} />;
}

/** The studio for one conversation: header, messages, composer, and wall. */
function Conversation({ id }: { id: string | null }) {
  const navigate = useNavigate();
  const conversation = useConversations((state) =>
    state.conversations.find((item) => item.id === id),
  );
  const { rename, remove, setPersona, unpin } = useConversations.getState();
  const active = useGeneration((state) => state.active);
  const failure = useGeneration((state) => state.failure);
  const server = useServer();
  const settings = useSettings();
  const mode = useUi((state) => state.mode);
  const setMode = useUi((state) => state.setMode);

  const [draft, setDraft] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [view, setView] = useState<View>("conversation");
  /** The message the wall asked to show. A new object each time, so the same one can repeat. */
  const [spot, setSpot] = useState<Spot>(null);
  // Wide screens show the wall beside the conversation. Narrow ones switch with tabs.
  const wide = useMediaQuery("(min-width: 80rem)");
  const textarea = useRef<HTMLTextAreaElement>(null);

  // --- Derived state ---
  const messages = conversation?.messages ?? [];
  const writingHere = active && active.conversationId === id ? active : null;
  const failureHere = failure && failure.conversationId === id ? failure : null;
  const personas = [...BUILT_IN_PERSONAS, ...settings.customPersonas];
  const personaId = findPersona(
    conversation?.personaId ?? settings.personaId,
    settings.customPersonas,
  ).id;
  const offered = mode === "image" ? server.config?.image : server.config?.chat;
  const chosen = mode === "image" ? settings.imageModel : settings.chatModel;
  const modelId = offered?.models.some((model) => model.id === chosen)
    ? chosen!
    : (offered?.defaultModel ?? "");
  const modelLabel = (modelIdOf?: string) =>
    modelIdOf
      ? ([
          ...(server.config?.chat.models ?? []),
          ...(server.config?.image.models ?? []),
        ].find((m) => m.id === modelIdOf)?.label ?? modelIdOf.split("/").pop())
      : undefined;
  const pins = conversation?.pins ?? [];
  const tabbed = !wide && Boolean(conversation);
  const showing: View = tabbed ? view : "conversation";

  const blockedReason =
    server.status !== "online"
      ? "The server is not connected yet."
      : active && !writingHere
        ? "Another conversation is getting its reply. Wait for it or stop it."
        : null;

  const { scroller, onScroll, following, follow } = useFollowScroll({
    count: messages.length,
    writing: writingHere,
    failure: failureHere,
  });
  useSpotlight(spot);

  // --- Actions ---
  const send = () => {
    const sentTo = useGeneration
      .getState()
      .send({ conversationId: id, text: draft, mode });
    if (!sentTo) return;
    setDraft("");
    follow();
    if (!id) navigate(`/c/${sentTo}`, { replace: true });
  };

  const pickStarter = (prompt: string, starterMode: typeof mode) => {
    setMode(starterMode);
    setDraft(prompt);
    requestAnimationFrame(() => {
      const element = textarea.current;
      element?.focus();
      element?.setSelectionRange(prompt.length, prompt.length);
    });
  };

  return (
    <main
      id="main"
      tabIndex={-1}
      className={clsx(
        "flex min-h-0 flex-1 flex-col focus:outline-none",
        personaTint(personaId),
      )}
    >
      <ConversationHeader
        conversation={conversation}
        onRename={(title) => conversation && rename(conversation.id, title)}
        onExport={() =>
          conversation &&
          downloadText(
            toMarkdown(
              conversation,
              findPersona(conversation.personaId, settings.customPersonas).name,
            ),
            exportFileName(conversation.title),
          )
        }
        onDelete={() => setConfirmDelete(true)}
      />
      {tabbed && (
        <ViewTabs view={view} onChange={setView} pinCount={pins.length} />
      )}

      <div className="flex min-h-0 flex-1">
        {/* ========== CONVERSATION ========== */}
        <div
          {...(tabbed && {
            id: VIEW_IDS.conversation.panel,
            role: "tabpanel",
            "aria-labelledby": VIEW_IDS.conversation.tab,
          })}
          hidden={showing !== "conversation"}
          className="flex min-w-0 flex-1 flex-col"
        >
          <div
            ref={scroller}
            onScroll={onScroll}
            className="persona-light relative min-h-0 flex-1 overflow-y-auto"
          >
            <MessageList
              conversation={conversation}
              writing={writingHere}
              failure={failureHere}
              canRegenerate={!active && server.status === "online"}
              online={server.status === "online"}
              modelLabel={modelLabel}
              onPickStarter={pickStarter}
            />
          </div>

          {/* ========== COMPOSER ========== */}
          <div className="relative shrink-0 px-3 pt-2 sm:px-6">
            {!following && (
              <Button
                size="sm"
                className="absolute -top-11 left-1/2 -translate-x-1/2 rounded-full shadow-md"
                onClick={follow}
              >
                <ArrowDown size={15} aria-hidden="true" />
                Latest
              </Button>
            )}
            <div className="mx-auto max-w-3xl">
              <ComposerNotice busyElsewhere={Boolean(active && !writingHere)} />
              <Composer
                value={draft}
                onChange={setDraft}
                mode={mode}
                onModeChange={setMode}
                onSubmit={send}
                onStop={() => useGeneration.getState().stop()}
                busy={Boolean(writingHere)}
                blockedReason={blockedReason}
                personas={personas}
                personaId={personaId}
                onPersonaChange={(next) => {
                  settings.setPersonaId(next);
                  if (conversation) setPersona(conversation.id, next);
                }}
                models={offered?.models ?? []}
                modelId={modelId}
                onModelChange={(next) =>
                  mode === "image"
                    ? settings.setImageModel(next)
                    : settings.setChatModel(next)
                }
                textareaRef={textarea}
              />
            </div>
            <Credit />
          </div>
        </div>

        {/* ========== WALL ========== */}
        {(wide || showing === "wall") && (
          <section
            {...(tabbed
              ? {
                  id: VIEW_IDS.wall.panel,
                  role: "tabpanel",
                  "aria-labelledby": VIEW_IDS.wall.tab,
                }
              : { "aria-label": "Wall" })}
            className="min-h-0 min-w-0 flex-1 overflow-y-auto xl:w-80 xl:flex-none xl:border-l xl:border-line"
          >
            <Wall
              conversation={conversation}
              showTitle={!tabbed}
              onShow={(messageId) => {
                setView("conversation");
                setSpot({ messageId });
              }}
              onUnpin={(pinId) => conversation && unpin(conversation.id, pinId)}
            />
          </section>
        )}
      </div>

      <p role="status" className="sr-only">
        {writingHere
          ? writingHere.mode === "image"
            ? "Creating the image"
            : "Writing a reply"
          : ""}
      </p>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this conversation?"
        description="Its messages and pictures will be removed from this browser. This cannot be undone."
        confirmLabel="Delete conversation"
        onConfirm={() => {
          if (!conversation) return;
          if (writingHere) useGeneration.getState().stop();
          remove(conversation.id);
          navigate("/", { replace: true });
        }}
        onClose={() => setConfirmDelete(false)}
      />
    </main>
  );
}
