import { Suspense, use } from "react";
import { browser } from "react-dom";
import { App } from "./App";
import { initialStore, savedStore } from "./store";

export function Page() {
  return (
    <Suspense
      fallback={
        // A change made before the saved data is ready would be lost.
        <div inert>
          <App store={initialStore} />
        </div>
      }
    >
      <SavedApp />
    </Suspense>
  );
}

function SavedApp() {
  use(browser("The saved data is in IndexedDB"));
  return <App store={use(savedStore)} />;
}
