/**
 * PinLoft: composer.
 *
 * Where a message is written. Chat or Image decides what Send does. The persona and model next to
 * it apply to that mode. Enter sends, Shift+Enter adds a line, and Escape stops a reply that is
 * being written.
 */

import clsx from "clsx";
import {
  ArrowUp,
  Brain,
  Cpu,
  ImageIcon,
  MessageSquare,
  Square,
} from "lucide-react";
import { useId, type RefObject } from "react";
import {
  MAX_IMAGE_PROMPT_CHARS,
  MAX_MESSAGE_CHARS,
  type ModelOption,
} from "@pinloft/shared";
import type { Mode, Persona } from "../../state/model.ts";
import { Select } from "../ui/Select.tsx";

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  mode: Mode;
  onModeChange: (mode: Mode) => void;
  onSubmit: () => void;
  onStop: () => void;
  busy: boolean;
  /**
   * Why sending is not possible right now (for example, the server is offline), or null when it is.
   */
  blockedReason: string | null;
  personas: Persona[];
  personaId: string;
  onPersonaChange: (id: string) => void;
  models: ModelOption[];
  modelId: string;
  onModelChange: (id: string) => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
}

const modes = [
  { value: "chat", label: "Chat", icon: MessageSquare },
  { value: "image", label: "Image", icon: ImageIcon },
] as const;

/**
 * The message box and its controls.
 */
export function Composer({
  value,
  onChange,
  mode,
  onModeChange,
  onSubmit,
  onStop,
  busy,
  blockedReason,
  personas,
  personaId,
  onPersonaChange,
  models,
  modelId,
  onModelChange,
  textareaRef,
}: ComposerProps) {
  const id = useId();
  const limit = mode === "image" ? MAX_IMAGE_PROMPT_CHARS : MAX_MESSAGE_CHARS;
  const tooLong = value.length > limit;
  const canSend =
    !busy && !blockedReason && value.trim().length > 0 && !tooLong;

  return (
    <form
      aria-label="Message"
      onSubmit={(event) => {
        event.preventDefault();
        if (canSend) onSubmit();
      }}
      className="rounded-2xl border border-line bg-raised shadow-[0_1px_2px_rgb(0_0_0/0.04),0_8px_24px_-12px_rgb(23_32_42/0.18)] transition-colors focus-within:border-accent/60"
    >
      <label htmlFor={`${id}-text`} className="sr-only">
        {mode === "image" ? "Describe the image" : "Message"}
      </label>
      <textarea
        id={`${id}-text`}
        ref={textareaRef}
        name="message"
        rows={2}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && busy) {
            event.preventDefault();
            onStop();
          }
          if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.nativeEvent.isComposing
          ) {
            event.preventDefault();
            if (canSend) onSubmit();
          }
        }}
        placeholder={
          mode === "image"
            ? "Describe the picture: subject, setting, light, style"
            : "Ask, draft, or think something through"
        }
        aria-describedby={`${id}-hint`}
        className="block max-h-[40dvh] min-h-16 w-full resize-none bg-transparent px-4 pt-3.5 pb-1 text-[1rem] leading-relaxed placeholder:text-muted/80 focus:outline-none [field-sizing:content]"
      />

      <div className="flex flex-wrap items-center gap-2 px-2.5 pb-2.5">
        {/* ========== MODE ========== */}
        <fieldset className="flex rounded-lg bg-bg p-0.5">
          <legend className="sr-only">What to make</legend>
          {modes.map(({ value: option, label, icon: Icon }) => (
            <label
              key={option}
              className={clsx(
                "flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-sm font-medium transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent",
                mode === option
                  ? "bg-raised text-ink shadow-sm"
                  : "text-muted hover:text-ink",
              )}
            >
              <input
                type="radio"
                name={`${id}-mode`}
                value={option}
                checked={mode === option}
                onChange={() => onModeChange(option)}
                className="sr-only"
              />
              <Icon size={15} aria-hidden="true" />
              {label}
            </label>
          ))}
        </fieldset>

        {/* ========== PERSONA AND MODEL ========== */}
        {/* On phones they take their own row under the mode and Send. */}
        <div className="flex gap-2 max-sm:order-last max-sm:w-full">
          {mode === "chat" && (
            <Select
              label="Persona"
              hideLabel
              name="persona"
              icon={
                <Brain size={15} aria-hidden="true" className="text-persona" />
              }
              value={personaId}
              onChange={onPersonaChange}
              options={personas.map((persona) => ({
                value: persona.id,
                label: persona.name,
              }))}
              className="w-40 max-sm:w-auto max-sm:flex-1"
            />
          )}
          {models.length > 0 && (
            <Select
              label={mode === "image" ? "Image model" : "Chat model"}
              hideLabel
              name={mode === "image" ? "image-model" : "chat-model"}
              icon={<Cpu size={15} aria-hidden="true" />}
              value={modelId}
              onChange={onModelChange}
              options={models.map((model) => ({
                value: model.id,
                label: model.label,
              }))}
              className="w-44 max-sm:w-auto max-sm:flex-1"
            />
          )}
        </div>

        {/* ========== SEND ========== */}
        <div className="ml-auto flex items-center gap-2">
          <span
            id={`${id}-hint`}
            className={clsx(
              "text-sm tabular-nums",
              tooLong ? "font-medium text-danger" : "text-muted",
              value.length < limit * 0.8 && "sr-only",
            )}
          >
            {value.length < limit * 0.8
              ? "Enter sends, Shift+Enter adds a line."
              : `${value.length.toLocaleString("en-US")} / ${limit.toLocaleString("en-US")}`}
          </span>
          {busy ? (
            <button
              type="button"
              onClick={onStop}
              aria-label="Stop"
              title="Stop (Esc)"
              className="flex size-10 cursor-pointer items-center justify-center rounded-xl bg-ink text-bg transition-opacity hover:opacity-85"
            >
              <Square size={14} fill="currentColor" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!canSend}
              aria-label={mode === "image" ? "Create image" : "Send"}
              title={
                blockedReason ?? (mode === "image" ? "Create image" : "Send")
              }
              className="flex size-10 cursor-pointer items-center justify-center rounded-xl bg-accent text-on-accent transition-colors hover:bg-accent-strong disabled:cursor-not-allowed disabled:bg-line disabled:text-muted"
            >
              <ArrowUp size={19} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
