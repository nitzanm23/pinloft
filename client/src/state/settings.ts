/**
 * PinLoft: settings store.
 *
 * Preferences that apply to every conversation: theme, temperature, the chosen models, the persona
 * for new conversations, and custom personas. Saved in this browser as pinloft:settings:v1.
 */

import { z } from "zod";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { TEMPERATURE } from "@pinloft/shared";
import { personaSchema, type Persona } from "./model.ts";
import { DEFAULT_PERSONA_ID } from "./personas.ts";
import { validatedStorage } from "./storage.ts";

export type Theme = "system" | "light" | "dark";

const settingsSchema = z.object({
  theme: z.enum(["system", "light", "dark"]),
  temperature: z.number().min(TEMPERATURE.min).max(TEMPERATURE.max),
  /** null follows the server's default model. */
  chatModel: z.string().nullable(),
  imageModel: z.string().nullable(),
  personaId: z.string().min(1),
  customPersonas: z.array(personaSchema).max(20),
});

type SettingsData = z.infer<typeof settingsSchema>;

interface SettingsState extends SettingsData {
  setTheme: (theme: Theme) => void;
  setTemperature: (temperature: number) => void;
  setChatModel: (model: string | null) => void;
  setImageModel: (model: string | null) => void;
  setPersonaId: (id: string) => void;
  savePersona: (persona: Persona) => void;
  deletePersona: (id: string) => void;
}

export const initialSettings: SettingsData = {
  theme: "system",
  temperature: TEMPERATURE.default,
  chatModel: null,
  imageModel: null,
  personaId: DEFAULT_PERSONA_ID,
  customPersonas: [],
};

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...initialSettings,
      setTheme: (theme) => set({ theme }),
      setTemperature: (temperature) => set({ temperature }),
      setChatModel: (chatModel) => set({ chatModel }),
      setImageModel: (imageModel) => set({ imageModel }),
      setPersonaId: (personaId) => set({ personaId }),
      savePersona: (persona) =>
        set((state) => ({
          customPersonas: state.customPersonas.some(
            (item) => item.id === persona.id,
          )
            ? state.customPersonas.map((item) =>
                item.id === persona.id ? persona : item,
              )
            : [...state.customPersonas, persona],
        })),
      deletePersona: (id) =>
        set((state) => ({
          customPersonas: state.customPersonas.filter((item) => item.id !== id),
          personaId:
            state.personaId === id ? DEFAULT_PERSONA_ID : state.personaId,
        })),
    }),
    {
      name: "pinloft:settings:v1",
      version: 1,
      storage: validatedStorage(settingsSchema),
      partialize: ({
        theme,
        temperature,
        chatModel,
        imageModel,
        personaId,
        customPersonas,
      }) => ({
        theme,
        temperature,
        chatModel,
        imageModel,
        personaId,
        customPersonas,
      }),
    },
  ),
);
