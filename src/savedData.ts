import useLocalStorageState from "use-local-storage-state";
import type { Product } from "./calc";
import { initialProducts } from "./initialProducts";

export interface Data {
  /** Their order decides ties. */
  products: Product[];
  /** null = the user hasn't said yet. */
  total: number | null;
  taxRate: number;
}

export const initialData: Data = { products: initialProducts, total: null, taxRate: 0.19 };

const serializer = {
  stringify: JSON.stringify,
  /** If this throws, the hook uses the initial data. */
  parse(text: string): Data {
    const data: unknown = JSON.parse(text);
    if (!isData(data)) throw new Error("The saved data has an unknown format");
    return data;
  },
};

export function useSavedData() {
  return useLocalStorageState<Data>("intereses", { defaultValue: initialData, serializer });
}

export function isInitialList(products: Product[]): boolean {
  return (
    products.length === initialProducts.length &&
    initialProducts.every((initial, index) =>
      Object.entries(initial).every(([key, value]) => products[index][key as keyof Product] === value),
    )
  );
}

function isData(data: unknown): data is Data {
  return (
    isRecord(data) &&
    Array.isArray(data.products) &&
    data.products.every(isProduct) &&
    (data.total === null || (isAmount(data.total) && data.total > 0)) &&
    isAmount(data.taxRate) &&
    data.taxRate <= 1
  );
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
