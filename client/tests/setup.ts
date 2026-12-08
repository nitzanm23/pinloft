/**
 * PinLoft: client test setup.
 *
 * Every test starts with empty storage and fresh stores, and the rendered page is removed after it.
 * The image store is replaced with an in-memory map, since the test browser has no IndexedDB.
 */

import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { fakeImageStore, savedImages } from "./fake-image-store.ts";

vi.mock("../src/lib/image-store.ts", () => fakeImageStore);
import { useConversations } from "../src/state/conversations.ts";
import { useGeneration } from "../src/state/generation.ts";
import { useServer } from "../src/state/server.ts";
import { initialSettings, useSettings } from "../src/state/settings.ts";
import { useStorageStatus } from "../src/state/storage.ts";
import { useUi } from "../src/state/ui.ts";

beforeEach(() => {
  localStorage.clear();
  savedImages.clear();
  useConversations.setState({ conversations: [] });
  useSettings.setState(initialSettings);
  useGeneration.setState({ active: null, failure: null });
  useServer.setState({ status: "connecting", config: null });
  useStorageStatus.setState({ failed: false });
  useUi.setState({ drawerOpen: false, settingsOpen: false, mode: "chat" });
});

afterEach(cleanup);
