/**
 * PinLoft: app.
 *
 * Routes, the color theme, and the first connection to the server. A hash router keeps every
 * address working on GitHub Pages, which serves a single file and knows nothing of app routes.
 */

import { useEffect } from "react";
import { HashRouter, Navigate, Route, Routes } from "react-router";
import { preloadMarkdown } from "./components/chat/LazyMarkdown.tsx";
import { AppShell } from "./components/layout/AppShell.tsx";
import ConversationPage from "./pages/ConversationPage.tsx";
import { useServer } from "./state/server.ts";
import { useSettings } from "./state/settings.ts";

/**
 * The application root.
 */
export default function App() {
  const theme = useSettings((state) => state.theme);

  // --- Theme ---
  useEffect(() => {
    const dark = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const resolved =
        theme === "system" ? (dark.matches ? "dark" : "light") : theme;
      document.documentElement.dataset.theme = resolved;
    };
    apply();
    dark.addEventListener("change", apply);
    return () => dark.removeEventListener("change", apply);
  }, [theme]);

  // --- Server and deferred code ---
  useEffect(() => {
    void useServer.getState().connect();
    preloadMarkdown();
  }, []);

  // Navigation commits at once instead of in a transition. A first message moves to its new
  // conversation while the reply streams, and every streamed word is an urgent store update that
  // would keep interrupting a transition, leaving the old page on screen for seconds.
  return (
    <HashRouter useTransitions={false}>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<ConversationPage />} />
          <Route path="c/:id" element={<ConversationPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
