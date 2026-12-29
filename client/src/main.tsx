/**
 * PinLoft: entry point.
 *
 * Sets up Zod for the Content-Security-Policy, loads the styles and fonts, and renders the app into
 * #root.
 */

import "./zod-config.ts";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./styles/index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
