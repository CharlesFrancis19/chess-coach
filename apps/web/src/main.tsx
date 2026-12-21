import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { Root } from "./app/Root";
import { AuthProvider } from "./features/auth/auth-context";
import { CoachKeyProvider } from "./features/coach/coach-key-context";
import "./styles/tokens.css";
import "./styles/base.css";

const container = document.getElementById("root");
if (!container) {
  throw new Error("No se encontró el contenedor #root");
}

createRoot(container).render(
  <StrictMode>
    <AuthProvider>
      <CoachKeyProvider>
        <Root />
      </CoachKeyProvider>
    </AuthProvider>
  </StrictMode>,
);
