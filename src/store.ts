import { createCollection, createIndexedDB, indexedDBCollectionOptions } from "@tanstack/react-db";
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

export type Store = Awaited<ReturnType<typeof openStore>>;

export const SETTINGS_ID = "settings";
/** Where the first version of the app kept everything. */
export const LEGACY_KEY = "intereses:v1";

interface Options {
  idbFactory?: IDBFactory;
  legacyStorage?: Pick<Storage, "getItem" | "removeItem">;
}

/**
 * Opens the saved data, or creates it on the first visit.
 * Rejects, without writing anything, if there is data that can't be read.
 */
export async function openStore({ idbFactory, legacyStorage }: Options = {}) {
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

  // The settings are written last, so without them the first visit didn't finish.
  if (!settings.has(SETTINGS_ID)) {
    const legacy = readLegacy(legacyStorage);
    await products.utils.importData(withPositions(legacy?.products ?? initialProducts));
    await settings
      .insert({ id: SETTINGS_ID, total: legacy?.total ?? null, taxRate: legacy?.taxRate ?? 0.19 })
      .when("settled");
    if (legacy) legacyStorage?.removeItem(LEGACY_KEY);
  }

  if (!isSettings(settings.get(SETTINGS_ID)) || !products.toArray.every(isStoredProduct)) {
    db.close();
    throw new Error("The saved data has an unknown format");
  }
  return { db, products, settings };
}

let loading: Promise<Store> | undefined;

/** Opens the data of this browser, once: React runs effects twice in development. */
export function loadStore(): Promise<Store> {
  return (loading ??= openStore({ legacyStorage: getLocalStorage() }));
}

/** Just reading `localStorage` throws if the browser blocks it. */
function getLocalStorage(): Storage | undefined {
  try {
    return localStorage;
  } catch {
    return undefined;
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

function readLegacy(storage: Options["legacyStorage"]) {
  try {
    const data: unknown = JSON.parse(storage?.getItem(LEGACY_KEY) ?? "null");
    if (!isRecord(data)) return undefined;
    const { products } = data;
    return Array.isArray(products) && products.every(isProduct) && isSettings(data)
      ? { total: data.total, taxRate: data.taxRate, products }
      : undefined;
  } catch {
    return undefined;
  }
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
