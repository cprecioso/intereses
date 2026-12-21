import "@vitejs/plugin-react/preamble";
import { StrictMode } from "react";
import { hydrateRoot } from "react-dom/client";
import { Document } from "./Document";

hydrateRoot(
  document,
  <StrictMode>
    <Document />
  </StrictMode>,
);
