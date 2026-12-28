/**
 * PinLoft: settings.
 *
 * Appearance, how inventive replies are (temperature), custom personas, and clearing everything
 * this browser keeps. Changes apply at once. There is no Save button to forget.
 */

import clsx from "clsx";
import { Monitor, Moon, Pencil, Plus, Sun, Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { MAX_SYSTEM_CHARS, TEMPERATURE } from "@pinloft/shared";
import { useConversations } from "../../state/conversations.ts";
import { personaSchema, type Persona } from "../../state/model.ts";
import { useSettings, type Theme } from "../../state/settings.ts";
import { useUi } from "../../state/ui.ts";
import { Button, IconButton } from "../ui/Button.tsx";
import { ConfirmDialog, Dialog } from "../ui/Dialog.tsx";

const themes: Array<{ value: Theme; label: string; icon: typeof Sun }> = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
];

/**
 * The settings dialog, opened from the sidebar.
 */
export function SettingsDialog() {
  const open = useUi((state) => state.settingsOpen);
  const setOpen = useUi((state) => state.setSettingsOpen);
  const settings = useSettings();
  const hasConversations = useConversations(
    (state) => state.conversations.length > 0,
  );
  const navigate = useNavigate();
  const [editing, setEditing] = useState<Persona | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const id = useId();

  return (
    <>
      <Dialog open={open} title="Settings" onClose={() => setOpen(false)}>
        <div className="space-y-7">
          {/* ========== APPEARANCE ========== */}
          <fieldset>
            <legend className="mb-2 font-medium">Appearance</legend>
            <div className="grid grid-cols-3 gap-2">
              {themes.map(({ value, label, icon: Icon }) => (
                <label
                  key={value}
                  className={clsx(
                    "flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border text-[0.95rem] transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent",
                    settings.theme === value
                      ? "border-accent bg-accent-soft font-medium"
                      : "border-line bg-raised hover:border-muted/60",
                  )}
                >
                  <input
                    type="radio"
                    name="theme"
                    value={value}
                    checked={settings.theme === value}
                    onChange={() => settings.setTheme(value)}
                    className="sr-only"
                  />
                  <Icon size={17} aria-hidden="true" />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>

          {/* ========== TEMPERATURE ========== */}
          <div>
            <div className="flex items-baseline justify-between">
              <label htmlFor={`${id}-temperature`} className="font-medium">
                Temperature
              </label>
              <output
                htmlFor={`${id}-temperature`}
                className="font-mono text-sm tabular-nums"
              >
                {settings.temperature.toFixed(1)}
              </output>
            </div>
            <input
              id={`${id}-temperature`}
              name="temperature"
              type="range"
              min={TEMPERATURE.min}
              max={TEMPERATURE.max}
              step={0.1}
              value={settings.temperature}
              onChange={(event) =>
                settings.setTemperature(Number(event.target.value))
              }
              aria-describedby={`${id}-temperature-hint`}
              className="mt-2 w-full accent-[var(--accent)]"
            />
            <p
              id={`${id}-temperature-hint`}
              className="mt-1 flex justify-between text-sm text-muted"
            >
              <span>Focused and consistent</span>
              <span>Loose and surprising</span>
            </p>
          </div>

          {/* ========== PERSONAS ========== */}
          <section aria-labelledby={`${id}-personas`}>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 id={`${id}-personas`} className="font-medium">
                Your personas
              </h3>
              {!editing && (
                <Button
                  size="sm"
                  onClick={() =>
                    setEditing({
                      id: crypto.randomUUID(),
                      name: "",
                      instruction: "",
                    })
                  }
                  disabled={settings.customPersonas.length >= 20}
                >
                  <Plus size={15} aria-hidden="true" />
                  New persona
                </Button>
              )}
            </div>
            {!settings.customPersonas.length && !editing && (
              <p className="text-[0.95rem] text-muted">
                A persona is the instruction sent first in every message of a
                conversation. Create one for a role you use often, then pick it
                next to the message box.
              </p>
            )}
            <ul className="space-y-2">
              {settings.customPersonas.map((persona) =>
                editing?.id === persona.id ? null : (
                  <li
                    key={persona.id}
                    className="flex items-center gap-2 rounded-lg border border-line bg-raised py-1 pr-1 pl-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{persona.name}</p>
                      <p className="truncate text-sm text-muted">
                        {persona.instruction}
                      </p>
                    </div>
                    <IconButton
                      label={`Edit ${persona.name}`}
                      onClick={() => setEditing(persona)}
                    >
                      <Pencil size={16} aria-hidden="true" />
                    </IconButton>
                    <IconButton
                      label={`Delete ${persona.name}`}
                      onClick={() => settings.deletePersona(persona.id)}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </IconButton>
                  </li>
                ),
              )}
            </ul>
            {editing && (
              <PersonaForm
                persona={editing}
                onSave={(persona) => {
                  settings.savePersona(persona);
                  setEditing(null);
                }}
                onCancel={() => setEditing(null)}
              />
            )}
          </section>

          {/* ========== DATA ========== */}
          <section
            aria-labelledby={`${id}-data`}
            className="border-t border-line pt-5"
          >
            <h3 id={`${id}-data`} className="font-medium">
              Your data
            </h3>
            <p className="mt-1 text-[0.95rem] text-muted">
              Conversations and pictures are saved only in this browser.
              Messages are sent to the server and its AI provider to get a
              reply. The server does not keep them.
            </p>
            <Button
              variant="secondary"
              className="mt-3 text-danger"
              disabled={!hasConversations}
              onClick={() => setConfirmClear(true)}
            >
              <Trash2 size={16} aria-hidden="true" />
              Delete all conversations
            </Button>
          </section>
        </div>
      </Dialog>

      <ConfirmDialog
        open={confirmClear}
        title="Delete every conversation?"
        description="All conversations and pictures will be removed from this browser. Your settings and personas stay. This cannot be undone."
        confirmLabel="Delete all"
        onConfirm={() => {
          useConversations.getState().clear();
          setOpen(false);
          navigate("/", { replace: true });
        }}
        onClose={() => setConfirmClear(false)}
      />
    </>
  );
}

// --- Persona form ---
function PersonaForm({
  persona,
  onSave,
  onCancel,
}: {
  persona: Persona;
  onSave: (persona: Persona) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [errors, setErrors] = useState<{ name?: string; instruction?: string }>(
    {},
  );
  const nameInput = useRef<HTMLInputElement>(null);

  // The form opens from "New persona" or "Edit": start in its first field.
  useEffect(() => {
    nameInput.current?.focus();
  }, []);

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const result = personaSchema.safeParse({
          id: persona.id,
          name: data.get("name"),
          instruction: data.get("instruction"),
        });
        if (result.success) return onSave(result.data);
        const found: typeof errors = {};
        for (const issue of result.error.issues) {
          const field = issue.path[0] as keyof typeof errors;
          found[field] ??= issue.message;
        }
        setErrors(found);
      }}
      className="mt-3 space-y-3 rounded-xl border border-line bg-raised p-4"
    >
      <div>
        <label
          htmlFor={`${id}-name`}
          className="mb-1.5 block text-sm font-medium"
        >
          Name
        </label>
        <input
          id={`${id}-name`}
          name="name"
          defaultValue={persona.name}
          maxLength={40}
          ref={nameInput}
          autoComplete="off"
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? `${id}-name-error` : undefined}
          placeholder="Product manager"
          className="h-10 w-full rounded-lg border border-line bg-panel px-3 aria-invalid:border-danger"
        />
        {errors.name && (
          <p id={`${id}-name-error`} className="mt-1 text-sm text-danger">
            {errors.name}
          </p>
        )}
      </div>
      <div>
        <label
          htmlFor={`${id}-instruction`}
          className="mb-1.5 block text-sm font-medium"
        >
          Instruction
        </label>
        <textarea
          id={`${id}-instruction`}
          name="instruction"
          defaultValue={persona.instruction}
          maxLength={MAX_SYSTEM_CHARS}
          rows={4}
          aria-invalid={Boolean(errors.instruction)}
          aria-describedby={
            errors.instruction ? `${id}-instruction-error` : undefined
          }
          placeholder="You are a product manager. Turn ideas into clear user stories with acceptance criteria."
          className="w-full rounded-lg border border-line bg-panel px-3 py-2 leading-relaxed aria-invalid:border-danger"
        />
        {errors.instruction && (
          <p
            id={`${id}-instruction-error`}
            className="mt-1 text-sm text-danger"
          >
            {errors.instruction}
          </p>
        )}
      </div>
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" variant="primary" type="submit">
          Save persona
        </Button>
      </div>
    </form>
  );
}
