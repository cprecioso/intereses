import { Suspense, use } from "react";
import { browser } from "react-dom";
import { App } from "./App";

export function Page() {
  return (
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
  );
}

function SavedApp() {
  use(browser("The saved data is in localStorage"));
  return <App />;
}
