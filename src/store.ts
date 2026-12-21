import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import initialProductsJson from "./initialProducts.json";
import { dataSchema, getIds, type Account, type Data, type Product } from "./schemas";
import { toVersion5 } from "./toVersion5";

interface State extends Data {
  addProduct: (product: Product) => void;
  replaceProduct: (id: string, product: Product) => void;
  /** Wherever it is: by itself or in a plan. */
  updateAccount: (account: Account) => void;
  deleteProduct: (id: string) => void;
  /** Turns them on if any is off. If not, turns off the first. */
  toggle: (...ids: string[]) => void;
  restoreProducts: () => void;
  setTotal: (total: number | null) => void;
  setTaxRate: (taxRate: number) => void;
}

// B100 Save is also listed with a TAE of 3 %, which contradicts its TIN. The TIN is the one to use.
const initialProducts = dataSchema.shape.products.parse(initialProductsJson);

const name = "intereses";
const version = 5;

const withoutStaleIds = ({ products, excluded }: Pick<Data, "products" | "excluded">) => {
  const ids = products.flatMap(getIds);
  return { products, excluded: excluded.filter((id) => ids.includes(id)) };
};

/** Why the changes aren't being saved. */
export const useWarning = create<"unsaved" | "unreadable" | null>(() => null);

const storage = createJSONStorage<State>(
  () => ({
    getItem(key) {
      try {
        return window.localStorage.getItem(key);
      } catch {
        useWarning.setState("unsaved");
        return null;
      }
    },
    setItem(key, text) {
      if (useWarning.getState() === "unreadable") return;
      if (useStore.persist.hasHydrated()) requestPersistence();
      try {
        window.localStorage.setItem(key, text);
        useWarning.setState(null);
      } catch {
        useWarning.setState("unsaved");
      }
    },
    removeItem: (key) => window.localStorage.removeItem(key),
  }),
  {
    // Versions 1 and 2 were saved without `state`, and version 1 also without its number.
    reviver: (key, value: any) =>
      key === "" && value?.state === undefined ? { state: value, version: value?.version ?? 1 } : value,
  },
);

export const useStore = create<State>()(
  persist(
    (set) => ({
      products: initialProducts,
      total: null,
      taxRate: 0.19,
      excluded: [],
      addProduct: (product) => set(({ products }) => ({ products: [...products, product] })),
      replaceProduct: (id, product) =>
        set(({ products, excluded }) =>
          withoutStaleIds({ products: products.map((old) => (old.id === id ? product : old)), excluded }),
        ),
      updateAccount: (account) => {
        const update = (old: Account) => (old.id === account.id ? account : old);
        set(({ products }) => ({
          products: products.map((product) =>
            product.kind === "account"
              ? update(product)
              : {
                  ...product,
                  plans: product.plans.map((plan) => ({ ...plan, accounts: plan.accounts.map(update) })),
                },
          ),
        }));
      },
      deleteProduct: (id) =>
        set(({ products, excluded }) =>
          withoutStaleIds({ products: products.filter((product) => product.id !== id), excluded }),
        ),
      toggle: (...ids) =>
        set(({ excluded }) => ({
          excluded: ids.some((id) => excluded.includes(id))
            ? excluded.filter((id) => !ids.includes(id))
            : [...excluded, ids[0]],
        })),
      restoreProducts: () => set({ products: initialProducts, excluded: [] }),
      setTotal: (total) => set({ total }),
      setTaxRate: (taxRate) => set({ taxRate }),
    }),
    {
      name,
      version,
      storage,
      // To change the format, raise `version` and convert the older ones here.
      migrate(state: any, savedVersion) {
        if (savedVersion > version) throw new Error("The saved data is from a newer version");
        if (savedVersion < 4) {
          // Each product said if it was active.
          const inactive = state.products.filter((product: any) => product.active === false);
          state.excluded = inactive.map((product: any) => product.id);
        }
        if (savedVersion < 5) return toVersion5(state);
        return state;
      },
      merge: (saved, current) => (saved === undefined ? current : { ...current, ...dataSchema.parse(saved) }),
      onRehydrateStorage: () => (_state, error) => {
        if (!error) return;
        // First the warning, so that the initial list doesn't replace the saved data.
        useWarning.setState("unreadable");
        useStore.setState(useStore.getInitialState());
      },
      // The functions above need the store to exist.
      skipHydration: true,
    },
  ),
);

if (typeof window !== "undefined") {
  void useStore.persist.rehydrate();
  // Another tab saved a change. If this one has changes that can't be saved, it keeps them.
  window.addEventListener("storage", ({ key }) => {
    if (key === name && !useWarning.getState()) void useStore.persist.rehydrate();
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
