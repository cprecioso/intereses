import { Suspense, use, useState } from "react";
import { browser } from "react-dom";
import { App } from "./App";
import { initialData, useSavedData } from "./savedData";

const NOT_PERSISTENT =
  "Este navegador no permite guardar los datos. Puedes usar la aplicación, pero perderás los cambios al cerrar la página.";
const UNREADABLE =
  "No se pueden leer tus datos guardados: están dañados o son de una versión más nueva de la aplicación. Siguen en el navegador, pero ahora ves la lista inicial y los cambios no se guardarán. Prueba a recargar la página. Si no se arregla, borra los datos del sitio para empezar de nuevo.";

export function Page() {
  return (
    <Suspense
      fallback={
        // Only in the server's HTML. A change made before the app starts would be lost.
        <div inert>
          <App data={initialData} setData={() => {}} />
        </div>
      }
    >
      <SavedApp />
    </Suspense>
  );
}

function SavedApp() {
  use(browser("The saved data is in localStorage"));
  const [data, setData, { isPersistent }] = useSavedData();
  const [unsavedData, setUnsavedData] = useState(initialData);
  return data === null ? (
    <App data={unsavedData} setData={setUnsavedData} warning={UNREADABLE} />
  ) : (
    <App data={data} setData={setData} warning={isPersistent ? undefined : NOT_PERSISTENT} />
  );
}
