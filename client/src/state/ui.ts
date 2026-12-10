/**
 * PinLoft: interface state.
 *
 * What several components share about the interface: the conversation drawer on narrow screens,
 * the settings dialog, and the Chat or Image mode. Not saved.
 */

import { create } from "zustand";
import type { Mode } from "./model.ts";

interface UiState {
  drawerOpen: boolean;
  settingsOpen: boolean;
  /** Chat or Image. Kept when moving between conversations. */
  mode: Mode;
  setDrawerOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  setMode: (mode: Mode) => void;
}

export const useUi = create<UiState>((set) => ({
  drawerOpen: false,
  settingsOpen: false,
  mode: "chat",
  setDrawerOpen: (drawerOpen) => set({ drawerOpen }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  setMode: (mode) => set({ mode }),
}));
