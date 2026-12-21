import { create } from "zustand";
import { persist, type PersistStorage } from "zustand/middleware";
import { initialProducts } from "./initialProducts";
import { currentVersion, initialData, parseSavedData } from "./savedData";
import type { Data, Product } from "./schemas";

interface State extends Data {
  /** Why the changes aren't being saved. */
  warning?: "unsaved" | "unreadable";
  addProduct: (product: Product) => void;
  updateProduct: (id: string, changes: Partial<Product>) => void;
  deleteProduct: (id: string) => void;
  restoreProducts: () => void;
  setTotal: (total: number | null) => void;
  setTaxRate: (taxRate: number) => void;
}

const storageKey = "intereses";

/** Never throws: `persist` would ignore the error, and the next change would replace the data. */
function read(key: string): Partial<State> | null {
  let text: string | null;
  try {
    text = window.localStorage.getItem(key);
  } catch {
    return { warning: "unsaved" };
  }
  return text === null ? null : (parseSavedData(text) ?? { ...initialData, warning: "unreadable" });
}

const storage: PersistStorage<Partial<State>> = {
  getItem(key) {
    const state = read(key);
    return state && { state, version: currentVersion };
  },
  setItem(key, { state, version }) {
    const previous = useStore.getState().warning;
    if (previous === "unreadable") return;
    requestPersistence();
    let warning: State["warning"];
    try {
      window.localStorage.setItem(key, JSON.stringify({ version, ...state }));
    } catch {
      warning = "unsaved";
    }
    if (warning !== previous) useStore.setState({ warning });
  },
  removeItem: (key) => window.localStorage.removeItem(key),
};

export const useStore = create<State>()(
  persist(
    (set) => ({
      ...initialData,
      addProduct: (product) => set(({ products }) => ({ products: [...products, product] })),
      updateProduct: (id, changes) =>
        set(({ products }) => ({
          products: products.map((product) => (product.id === id ? { ...product, ...changes } : product)),
        })),
      deleteProduct: (id) => set(({ products }) => ({ products: products.filter((product) => product.id !== id) })),
      restoreProducts: () => set({ products: initialProducts }),
      setTotal: (total) => set({ total }),
      setTaxRate: (taxRate) => set({ taxRate }),
    }),
    {
      name: storageKey,
      version: currentVersion,
      storage,
      partialize: ({ products, total, taxRate }) => ({ products, total, taxRate }),
    },
  ),
);

if (typeof window !== "undefined") {
  // Another tab saved a change. If this one has changes that can't be saved, it keeps them.
  window.addEventListener("storage", ({ key }) => {
    if (key === storageKey && !useStore.getState().warning) void useStore.persist.rehydrate();
  });
}

let persistenceRequested = false;

/**
 * Asks the browser not to evict the data when it runs out of space. Waits for the
 * first change, because Firefox asks the user. Everything works the same if denied.
 */
function requestPersistence() {
  if (persistenceRequested) return;
  persistenceRequested = true;
  navigator.storage?.persist?.().catch(() => undefined);
}
