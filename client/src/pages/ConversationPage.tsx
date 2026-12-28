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
import { ArrowDown, RotateCcw, TriangleAlert, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Navigate, useNavigate, useParams } from "react-router";
import { Composer } from "../components/chat/Composer.tsx";
import { ConversationHeader } from "../components/chat/ConversationHeader.tsx";
import { EmptyState } from "../components/chat/EmptyState.tsx";
import { LazyMarkdown as Markdown } from "../components/chat/LazyMarkdown.tsx";
import { MessageItem } from "../components/chat/MessageItem.tsx";
import { Credit } from "../components/layout/Credit.tsx";
import { Button } from "../components/ui/Button.tsx";
import { ConfirmDialog } from "../components/ui/Dialog.tsx";
import { Wall } from "../components/wall/Wall.tsx";
import { VIEW_IDS, ViewTabs, type View } from "../components/wall/ViewTabs.tsx";
import { useMediaQuery } from "../hooks/use-media-query.ts";
import { downloadText, toMarkdown } from "../lib/export.ts";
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

function Conversation({ id }: { id: string | null }) {
  const navigate = useNavigate();
  const conversation = useConversations((state) =>
    state.conversations.find((item) => item.id === id),
  );
  const { rename, remove, setPersona, pin, unpin } =
    useConversations.getState();
  const active = useGeneration((state) => state.active);
  const failure = useGeneration((state) => state.failure);
  const server = useServer();
  const settings = useSettings();
  const mode = useUi((state) => state.mode);
  const setMode = useUi((state) => state.setMode);

  const [draft, setDraft] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [following, setFollowing] = useState(true);
  const [view, setView] = useState<View>("conversation");
  /** The message the wall asked to show. A new object each time, so the same one can repeat. */
  const [spot, setSpot] = useState<{ messageId: string } | null>(null);
  // Wide screens show the wall beside the conversation. Narrow ones switch with tabs.
  const wide = useMediaQuery("(min-width: 80rem)");
  const scroller = useRef<HTMLDivElement>(null);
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
  const lastIndex = messages.length - 1;
  const pins = conversation?.pins ?? [];
  const tabbed = !wide && Boolean(conversation);
  const showing: View = tabbed ? view : "conversation";
  const wholePin = (messageId: string) =>
    pins.find(
      (item) => item.messageId === messageId && item.kind !== "passage",
    );

  const blockedReason =
    server.status !== "online"
      ? "The server is not connected yet."
      : active && !writingHere
        ? "Another conversation is getting its reply. Wait for it or stop it."
        : null;

  // --- Scrolling ---
  useEffect(() => {
    // An empty conversation stays at the top, where its invitation starts.
    if (!following || (!messages.length && !writingHere)) return;
    const element = scroller.current;
    element?.scrollTo({ top: element.scrollHeight });
  }, [following, messages.length, writingHere, failureHere]);

  // A message chosen on the wall scrolls into view and glows briefly.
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

  // --- Actions ---
  const send = () => {
    const sentTo = useGeneration
      .getState()
      .send({ conversationId: id, text: draft, mode });
    if (!sentTo) return;
    setDraft("");
    setFollowing(true);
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
            `${
              conversation.title
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, "-")
                .replace(/^-|-$/g, "")
                .slice(0, 50) || "conversation"
            }.md`,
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
            onScroll={(event) => {
              const element = event.currentTarget;
              setFollowing(
                element.scrollHeight -
                  element.scrollTop -
                  element.clientHeight <
                  80,
              );
            }}
            className="persona-light relative min-h-0 flex-1 overflow-y-auto"
          >
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-6 sm:px-6">
              {!messages.length && !writingHere && (
                <EmptyState onPick={pickStarter} />
              )}

              {messages.map((message, index) => (
                <MessageItem
                  key={message.id}
                  message={message}
                  prompt={
                    message.image ? messages[index - 1]?.content : undefined
                  }
                  modelLabel={
                    message.role === "assistant"
                      ? modelLabel(message.model)
                      : undefined
                  }
                  pinned={Boolean(wholePin(message.id))}
                  onPin={
                    conversation && message.role === "assistant"
                      ? (passage) =>
                          pin(conversation.id, {
                            kind: passage
                              ? "passage"
                              : message.image
                                ? "image"
                                : "reply",
                            messageId: message.id,
                            text: passage,
                          })
                      : undefined
                  }
                  onUnpin={() => {
                    const pinned = wholePin(message.id);
                    if (conversation && pinned)
                      unpin(conversation.id, pinned.id);
                  }}
                  onRegenerate={
                    index === lastIndex &&
                    message.role === "assistant" &&
                    !active &&
                    server.status === "online"
                      ? () =>
                          useGeneration.getState().regenerate(conversation!.id)
                      : undefined
                  }
                />
              ))}

              {writingHere && (
                <Pending
                  text={writingHere.text}
                  mode={writingHere.mode}
                  prompt={messages[lastIndex]?.content ?? ""}
                />
              )}

              {failureHere && (
                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-xl border border-danger/40 bg-danger-soft p-4"
                >
                  <TriangleAlert
                    size={19}
                    aria-hidden="true"
                    className="mt-0.5 shrink-0 text-danger"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">The reply did not arrive</p>
                    <p className="mt-1 text-[0.95rem] text-ink/85">
                      {failureHere.message}
                    </p>
                    <Button
                      size="sm"
                      className="mt-3"
                      disabled={server.status !== "online"}
                      onClick={() => useGeneration.getState().retry()}
                    >
                      <RotateCcw size={15} aria-hidden="true" />
                      Try again
                    </Button>
                  </div>
                  <button
                    type="button"
                    aria-label="Dismiss"
                    onClick={() => useGeneration.getState().dismissFailure()}
                    className="cursor-pointer rounded-md p-1 text-muted hover:text-ink"
                  >
                    <X size={17} aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* ========== COMPOSER ========== */}
          <div className="relative shrink-0 px-3 pt-2 sm:px-6">
            {!following && (
              <Button
                size="sm"
                className="absolute -top-11 left-1/2 -translate-x-1/2 rounded-full shadow-md"
                onClick={() => setFollowing(true)}
              >
                <ArrowDown size={15} aria-hidden="true" />
                Latest
              </Button>
            )}
            <div className="mx-auto max-w-3xl">
              {active && !writingHere ? (
                <Notice text="A reply is still being written in another conversation.">
                  <button
                    type="button"
                    onClick={() => useGeneration.getState().stop()}
                    className="cursor-pointer font-medium text-accent underline underline-offset-2"
                  >
                    Stop it
                  </button>
                </Notice>
              ) : (
                <ConnectionNotice />
              )}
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

// --- Pending reply ---
interface PendingProps {
  text: string;
  mode: "chat" | "image";
  /** The prompt of a picture being made, written on its frame. */
  prompt: string;
}

function Pending({ text, mode, prompt }: PendingProps) {
  if (mode === "image")
    return (
      <figure className="paper w-full max-w-md p-2.5 pb-0">
        <div className="developing flex aspect-square items-end p-4">
          <p className="text-sm text-white/80">
            Creating the image. This can take up to a minute.
          </p>
        </div>
        <figcaption className="px-1 pt-2 pb-2.5 font-hand text-[1.2rem] leading-tight">
          <span className="line-clamp-2">{prompt}</span>
        </figcaption>
      </figure>
    );
  // The reply is formatted as it arrives. The cursor follows the last block (see .streaming).
  return (
    <div className="reply streaming" aria-busy="true">
      {text ? <Markdown text={text} /> : <p />}
    </div>
  );
}

// --- Connection ---
function ConnectionNotice() {
  const status = useServer((state) => state.status);
  const connect = useServer((state) => state.connect);

  // A normal connection takes a moment and needs no note (the sidebar shows it). A note that came
  // and went would shift the page.
  if (status === "connecting" || status === "online") return null;

  return (
    <Notice
      text={
        status === "waking"
          ? "Waking the server. The free host pauses it when nobody is using it. It is usually ready within a minute."
          : "Can't reach the PinLoft server right now."
      }
    >
      {status === "offline" && (
        <button
          type="button"
          onClick={() => void connect()}
          className="cursor-pointer font-medium text-accent underline underline-offset-2"
        >
          Try again
        </button>
      )}
    </Notice>
  );
}

/** A one-line note above the composer, with an optional action. */
function Notice({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center gap-2 rounded-lg bg-panel px-3 py-2 text-sm text-muted">
      <span className="flex-1">{text}</span>
      {children}
    </div>
  );
}
