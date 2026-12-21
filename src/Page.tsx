import { Suspense, use } from "react";
import { browser } from "react-dom";
import { App } from "./App";
import { initialStore, savedStore, type Store } from "./store";

export function Page() {
  // Outside the boundary, so the browser waits with the server's HTML instead of rendering the fallback.
  const store = use(savedStore);
  return (
    <Suspense
      fallback={
        // A change made before the saved data is ready would be lost.
        <div inert>
          <App store={initialStore} />
        </div>
      }
    >
      <SavedApp store={store} />
    </Suspense>
  );
}

function SavedApp({ store }: { store: Store }) {
  use(browser("The saved data is in IndexedDB"));
  return <App store={store} />;
}
