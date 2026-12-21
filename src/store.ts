import {
  createCollection,
  createIndexedDB,
  indexedDBCollectionOptions,
  localOnlyCollectionOptions,
  type Collection,
} from "@tanstack/react-db";
import type { Product } from "./calc";
import { initialProducts } from "./initialProducts";

/** `position` keeps the list's order, which decides ties. */
export type StoredProduct = Product & { position: number };

export interface Settings {
  id: typeof SETTINGS_ID;
  /** null = the user hasn't said yet. */
  total: number | null;
  taxRate: number;
}

export interface Store {
  products: Collection<StoredProduct, string>;
  settings: Collection<Settings, string>;
  restoreProducts: () => Promise<unknown>;
  /** The saved data couldn't be read, so the changes aren't saved. */
  failed?: boolean;
}

export const SETTINGS_ID = "settings";
const initialSettings: Settings = { id: SETTINGS_ID, total: null, taxRate: 0.19 };

/**
 * Opens the saved data, or creates it on the first visit.
 * Rejects, without writing anything, if there is data that can't be read.
 */
export async function openStore(idbFactory?: IDBFactory) {
  const db = await createIndexedDB({
    name: "intereses",
    version: 1,
    stores: ["products", "settings"],
    idbFactory,
  });
  const products = createCollection(
    indexedDBCollectionOptions<StoredProduct, string>({ db, name: "products", getKey: (product) => product.id }),
  );
  const settings = createCollection(
    indexedDBCollectionOptions<Settings, string>({ db, name: "settings", getKey: (row) => row.id }),
  );
  await Promise.all([products.preload(), settings.preload()]);
  const restoreProducts = () => products.utils.importData(withPositions(initialProducts));

  // The settings are written last, so without them the first visit didn't finish.
  if (!settings.has(SETTINGS_ID)) {
    await restoreProducts();
    await settings.insert(initialSettings).when("settled");
  }

  if (!isSettings(settings.get(SETTINGS_ID)) || !products.toArray.every(isStoredProduct)) {
    db.close();
    throw new Error("The saved data has an unknown format");
  }
  return { db, products, settings, restoreProducts };
}

/** The initial data, only in memory. */
export function createInitialStore(): Store {
  const products = createCollection(
    localOnlyCollectionOptions<StoredProduct, string>({
      getKey: (product) => product.id,
      initialData: withPositions(initialProducts),
    }),
  );
  const settings = createCollection(
    localOnlyCollectionOptions<Settings, string>({ getKey: (row) => row.id, initialData: [initialSettings] }),
  );
  return {
    products,
    settings,
    async restoreProducts() {
      if (products.size > 0) await products.delete([...products.keys()]).when("settled");
      await products.insert(withPositions(initialProducts)).when("settled");
    },
  };
}

/** What the server renders, and the browser until the saved data is ready. */
export const initialStore = createInitialStore();
export const savedStore = loadStore();

async function loadStore(): Promise<Store> {
  if (import.meta.env.SSR) return initialStore;
  try {
    return await openStore();
  } catch (error) {
    console.error(error);
    return { ...initialStore, failed: true };
  }
}

export function withPositions(products: Product[]): StoredProduct[] {
  return products.map((product, position) => ({ ...product, position }));
}

export function isInitialList(products: Product[]): boolean {
  return (
    products.length === initialProducts.length &&
    initialProducts.every((initial, index) =>
      Object.entries(initial).every(([key, value]) => products[index][key as keyof Product] === value),
    )
  );
}

function isSettings(data: unknown): data is Pick<Settings, "total" | "taxRate"> {
  return (
    isRecord(data) &&
    (data.total === null || (isAmount(data.total) && data.total > 0)) &&
    isAmount(data.taxRate) &&
    data.taxRate <= 1
  );
}

function isStoredProduct(data: unknown): data is StoredProduct {
  return isRecord(data) && Number.isInteger(data.position) && isProduct(data);
}

function isProduct(data: unknown): data is Product {
  return (
    isRecord(data) &&
    typeof data.id === "string" &&
    typeof data.name === "string" &&
    typeof data.active === "boolean" &&
    (data.rateType === "TAE" || data.rateType === "TIN") &&
    isAmount(data.rate) &&
    Number.isInteger(data.paymentsPerYear) &&
    Number(data.paymentsPerYear) >= 1 &&
    (data.max === null || (isAmount(data.max) && data.max > 0)) &&
    isAmount(data.monthlyFee) &&
    isAmount(data.yearlyFee) &&
    (data.taxTiming === "payment" || data.taxTiming === "year")
  );
}

function isRecord(data: unknown): data is Record<string, unknown> {
  return typeof data === "object" && data !== null;
}

function isAmount(data: unknown): data is number {
  return typeof data === "number" && Number.isFinite(data) && data >= 0;
}
