import { useEffect, useState } from "react";
import { App } from "./App";
import { Loading } from "./Loading";
import { loadStore, type Store } from "./store";

/** The saved data is only in the browser, so the server and the first render show the page without it. */
export function Page() {
  const [store, setStore] = useState<Store>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    loadStore().then(setStore, (error: unknown) => {
      console.error(error);
      setFailed(true);
    });
  }, []);

  if (store) return <App store={store} />;
  if (!failed) return <Loading />;
  return (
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
    </main>
  );
}
