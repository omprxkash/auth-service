import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App.js";
import "./i18n/index.js";
import { applyPolyfillsIfNeeded } from "./polyfills/index.js";
import "./styles.css";

await applyPolyfillsIfNeeded();

const root = createRoot(document.getElementById("root")!);
root.render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
