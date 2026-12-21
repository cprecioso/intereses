import { Suspense, use } from "react";
import { browser } from "react-dom";
import { About } from "./About";
import { App } from "./App";

export function Page() {
  return (
    <main>
      <h1>Intereses</h1>
      <p className="intro">
        Calcula cómo repartir tu dinero entre cuentas remuneradas y depósitos para ganar lo máximo en un año, después de
        impuestos y comisiones. <a href="#como-funciona">Cómo funciona</a>
      </p>
      <Suspense
        fallback={
          // Only in the server's HTML. A change made before the app starts would be lost.
          <div inert>
            <App />
          </div>
        }
      >
        <SavedApp />
      </Suspense>
      <About />
    </main>
  );
}

function SavedApp() {
  use(browser("The saved data is in localStorage"));
  return <App />;
}
