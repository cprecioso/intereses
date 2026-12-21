import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { getActiveAccounts } from "./calc";
import initialProductsJson from "./initialProducts.json";
import {
  dataSchema,
  getAccounts,
  getIds,
  hasPlanChoice,
  replaceAccount,
  type Account,
  type Data,
  type Fee,
  type Product,
} from "./schemas";
import { toVersion5 } from "./toVersion5";

interface State extends Data {
  addProduct: (product: Product) => void;
  replaceProduct: (id: string, product: Product) => void;
  /** Wherever it is: by itself or in a plan, whose fee can change too. */
  updateAccount: (account: Account, planFee?: Fee | null) => void;
  deleteProduct: (id: string) => void;
  /** Turns a product or one of its accounts on or off, and no other. */
  toggle: (id: string) => void;
  restoreProducts: () => void;
  dismissInitialList: () => void;
  setTotal: (total: number | null) => void;
  setParameter: (id: string, value: number | string | null) => void;
}

const initialProducts = dataSchema.shape.products.parse(initialProductsJson);

/** A hash (FNV-1a) of the parsed products, so the format of the JSON doesn't matter. */
const getListId = (products: Product[]) =>
  [...JSON.stringify(products)].reduce((hash, char) => Math.imul(hash ^ char.codePointAt(0)!, 0x01000193), 0x811c9dc5);

export const initialListId = getListId(initialProducts);

const name = "intereses";
const version = 8;

const withoutStaleIds = ({ products, excluded, parameters }: Pick<Data, "products" | "excluded" | "parameters">) => {
  const ids = products.flatMap(getIds);
  const current = Object.entries(parameters).filter(
    // A text is the id of a plan.
    ([id, value]) => ids.includes(id) && (typeof value !== "string" || ids.includes(value)),
  );
  return { products, excluded: excluded.filter((id) => ids.includes(id)), parameters: Object.fromEntries(current) };
};

const flip = (ids: string[], id: string) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]);

/** The accounts of the new plan are off if those with the same name in the old one are. */
function moveToPlan(products: Product[], excluded: string[], oldId: unknown, newId: unknown): string[] {
  const plans = products.flatMap((product) => (product.kind === "provider" ? product.plans : []));
  const getAccountsOf = (planId: unknown) => plans.find(({ id }) => id === planId)?.accounts ?? [];
  return getAccountsOf(newId).reduce((excluded, { id, name }) => {
    const old = getAccountsOf(oldId).find((account) => account.name === name);
    return old && excluded.includes(old.id) !== excluded.includes(id) ? flip(excluded, id) : excluded;
  }, excluded);
}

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
      excluded: [],
      parameters: {},
      initialListId,
      addProduct: (product) => set(({ products }) => ({ products: [...products, product] })),
      replaceProduct: (id, product) =>
        set(({ products, ...state }) =>
          withoutStaleIds({ ...state, products: products.map((old) => (old.id === id ? product : old)) }),
        ),
      updateAccount: (account, planFee) =>
        set(({ products }) => ({
          products: products.map((product) => replaceAccount(product, account, planFee)),
        })),
      deleteProduct: (id) =>
        set(({ products, ...state }) =>
          withoutStaleIds({ ...state, products: products.filter((product) => product.id !== id) }),
        ),
      toggle: (id) =>
        set(({ products, excluded }) => {
          const product = products.find((product) => getIds(product).includes(id));
          if (!product || product.id === id) return { excluded: flip(excluded, id) };
          // The ids of its provider and plans become those of their accounts, so that the others don't change.
          const planIds =
            product.kind === "provider" && hasPlanChoice(product) ? product.plans.map(({ id }) => id) : [];
          const used = excluded.filter((id) => !planIds.includes(id));
          const active = getActiveAccounts([product], used).map(({ account }) => account.id);
          const off = getAccounts(product).flatMap(({ account }) => (active.includes(account.id) ? [] : [account.id]));
          return { excluded: [...excluded.filter((id) => !getIds(product).includes(id)), ...flip(off, id)] };
        }),
      restoreProducts: () =>
        set(({ parameters }) => ({
          ...withoutStaleIds({ products: initialProducts, excluded: [], parameters }),
          initialListId,
        })),
      dismissInitialList: () => set({ initialListId }),
      setTotal: (total) => set({ total }),
      setParameter: (id, value) =>
        set(({ products, excluded, parameters }) => ({
          parameters: { ...parameters, [id]: value },
          excluded: moveToPlan(products, excluded, parameters[id], value),
        })),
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
        if (savedVersion < 5) state = toVersion5(state);
        if (savedVersion < 6) state.parameters = {};
        // The user could change it.
        delete state.taxRate;
        // It's not known which one it was, so any difference counts as a newer list.
        if (savedVersion < 8) state.initialListId = getListId(dataSchema.shape.products.parse(state.products));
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
