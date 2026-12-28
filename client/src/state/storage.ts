/**
 * PinLoft: validated browser storage.
 *
 * A storage adapter for Zustand's persist middleware. Reading checks the saved value against a
 * schema and starts fresh if it does not match. Writing reports a full or unavailable storage
 * instead of throwing, so the app keeps working in the open tab.
 */

import type { PersistStorage, StorageValue } from "zustand/middleware";
import type { ZodType } from "zod";
import { create } from "zustand";

// --- Storage status ---
/** Whether the last save failed. The app shell shows a warning while it is true. */
export const useStorageStatus = create<{
  failed: boolean;
  dismiss: () => void;
}>((set) => ({
  failed: false,
  dismiss: () => set({ failed: false }),
}));

/**
 * Creates storage for a persisted store whose saved state must match the schema.
 */
export function validatedStorage<S>(schema: ZodType<S>): PersistStorage<S> {
  return {
    getItem(name) {
      let raw: string | null;
      try {
        raw = localStorage.getItem(name);
      } catch {
        return null;
      }
      if (!raw) return null;
      try {
        const saved = JSON.parse(raw) as { state?: unknown; version?: unknown };
        const state = schema.safeParse(saved.state);
        if (state.success && typeof saved.version === "number")
          return { state: state.data, version: saved.version };
      } catch {
        // Not JSON. Handled below like any other invalid value.
      }
      console.warn(`Saved data in "${name}" was not valid and was reset.`);
      return null;
    },

    setItem(name, value: StorageValue<S>) {
      try {
        localStorage.setItem(name, JSON.stringify(value));
        if (useStorageStatus.getState().failed)
          useStorageStatus.setState({ failed: false });
      } catch {
        useStorageStatus.setState({ failed: true });
      }
    },

    removeItem(name) {
      try {
        localStorage.removeItem(name);
      } catch {
        // Storage is unavailable. There is nothing to remove.
      }
    },
  };
}
