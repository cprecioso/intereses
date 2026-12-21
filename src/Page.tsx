import { use, useDeferredValue } from "react";
import { App } from "./App";
import { initialStore, savedStore, type Store } from "./store";

export function Page() {
  // The first render uses the initial data, like the server. React then waits for the saved data in the background.
  const source = useDeferredValue<Store | Promise<Store>>(savedStore, initialStore);
  const store = source instanceof Promise ? use(source) : source;
  const loading = store === initialStore;
  return <App key={loading ? "initial" : "saved"} store={store} inert={loading} />;
}
