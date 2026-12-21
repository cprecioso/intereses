import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { openStore } from "./store";
import "./styles.css";

const root = createRoot(document.getElementById("root")!);

root.render(
  <main>
    <p role="status">Cargando tus datos…</p>
  </main>,
);

openStore({ legacyStorage: getLocalStorage() }).then(
  (store) =>
    root.render(
      <StrictMode>
        <App store={store} />
      </StrictMode>,
    ),
  (error: unknown) => {
    console.error(error);
    root.render(
      <main>
        <h1>Intereses</h1>
        <div className="notice" role="alert">
          <p>
            No se han podido leer los datos guardados en este navegador. No se ha borrado ni cambiado nada. Si usas una
            ventana privada, prueba en una normal.
          </p>
          <button type="button" onClick={() => location.reload()}>
            Reintentar
          </button>
        </div>
      </main>,
    );
  },
);

/** Just reading `localStorage` throws if the browser blocks it. */
function getLocalStorage(): Storage | undefined {
  try {
    return localStorage;
  } catch {
    return undefined;
  }
}
