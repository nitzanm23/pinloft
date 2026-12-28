/**
 * PinLoft: app shell.
 *
 * The sidebar beside the page on wide screens, or in a drawer (a native <dialog>) on narrow ones,
 * the storage warning, the settings dialog, and the current page.
 */

import { TriangleAlert, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { Outlet } from "react-router";
import { useStorageStatus } from "../../state/storage.ts";
import { useUi } from "../../state/ui.ts";
import { SettingsDialog } from "../settings/SettingsDialog.tsx";
import { IconButton } from "../ui/Button.tsx";
import { Sidebar } from "./Sidebar.tsx";

/**
 * The layout every page renders in.
 */
export function AppShell() {
  const drawerOpen = useUi((state) => state.drawerOpen);
  const setDrawerOpen = useUi((state) => state.setDrawerOpen);
  const storageFailed = useStorageStatus((state) => state.failed);
  const dismissStorage = useStorageStatus((state) => state.dismiss);
  const drawer = useRef<HTMLDialogElement>(null);

  // --- Drawer ---
  useEffect(() => {
    const dialog = drawer.current;
    if (!dialog) return;
    if (drawerOpen && !dialog.open) dialog.showModal();
    if (!drawerOpen && dialog.open) dialog.close();
  }, [drawerOpen]);

  // The drawer closes when the window grows wide enough to show the sidebar.
  useEffect(() => {
    const wide = matchMedia("(min-width: 64rem)");
    const close = () => wide.matches && setDrawerOpen(false);
    wide.addEventListener("change", close);
    return () => wide.removeEventListener("change", close);
  }, [setDrawerOpen]);

  return (
    <div className="flex h-dvh overflow-hidden">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-accent px-4 py-2 text-on-accent focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to the conversation
      </a>

      <aside className="hidden w-72 shrink-0 border-r border-line lg:block">
        <Sidebar />
      </aside>

      {/* A click on the backdrop lands on the dialog itself. Keyboard users close it with Escape
          (native), so the click only adds a way for the mouse. */}
      {/* eslint-disable-next-line jsx-a11y-x/click-events-have-key-events, jsx-a11y-x/no-noninteractive-element-interactions */}
      <dialog
        ref={drawer}
        aria-label="Conversations"
        onCancel={(event) => {
          event.preventDefault();
          setDrawerOpen(false);
        }}
        onClick={(event) =>
          event.target === event.currentTarget && setDrawerOpen(false)
        }
        className="m-0 h-dvh max-h-none w-[min(20rem,88vw)] max-w-none border-r border-line bg-panel p-0 text-ink lg:hidden"
      >
        {drawerOpen && <Sidebar onClose={() => setDrawerOpen(false)} />}
      </dialog>

      <div className="flex min-w-0 flex-1 flex-col">
        {storageFailed && (
          <div
            role="alert"
            className="flex items-center gap-3 border-b border-line bg-sun/25 px-4 py-2 text-sm"
          >
            <TriangleAlert size={18} aria-hidden="true" className="shrink-0" />
            <p className="flex-1">
              This browser could not save your latest changes. Delete old
              conversations to free space. Until then, changes last only while
              this tab is open.
            </p>
            <IconButton
              label="Dismiss"
              onClick={dismissStorage}
              className="size-8"
            >
              <X size={16} aria-hidden="true" />
            </IconButton>
          </div>
        )}
        <Outlet />
      </div>

      <SettingsDialog />
    </div>
  );
}
