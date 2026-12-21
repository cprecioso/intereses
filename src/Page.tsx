import { Suspense, use, useState } from "react";
import { browser } from "react-dom";
import { App } from "./App";
import { initialData, readData } from "./savedData";

export function Page() {
  return (
    <Suspense
      fallback={
        // Only in the server's HTML. A change made before the app starts would be lost.
        <div inert>
          <App initialData={initialData} canSave />
        </div>
      }
    >
      <SavedApp />
    </Suspense>
  );
}

function SavedApp() {
  use(browser("The saved data is in localStorage"));
  const [data] = useState(readData);
  return <App initialData={data ?? initialData} canSave={data !== null} />;
}
