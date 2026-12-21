import { Suspense, use } from "react";
import { browser } from "react-dom";
import { App } from "./App";
import { initialData, useSavedData } from "./savedData";

export function Page() {
  return (
    <Suspense
      fallback={
        // Only in the server's HTML. A change made before the app starts would be lost.
        <div inert>
          <App data={initialData} setData={() => {}} isPersistent />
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
  return <App data={data} setData={setData} isPersistent={isPersistent} />;
}
