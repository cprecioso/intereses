import useLocalStorageState from "use-local-storage-state";
import * as z from "zod/mini";
import { initialProducts } from "./initialProducts";
import { dataSchema, type Data, type Product } from "./schemas";

export const initialData: Data = { products: initialProducts, total: null, taxRate: 0.19 };

type SavedData = Record<string, unknown>;

/**
 * The first one converts version 1 to version 2, and so on. To change the format,
 * add one at the end. Never edit or remove the others.
 */
const migrations: ((data: SavedData) => SavedData)[] = [
  // Version 1 is the same data, saved without a version.
  (data) => data,
];

const currentVersion = migrations.length + 1;

const versionedSchema = z.looseObject({
  version: z._default(z.int().check(z.gte(1), z.lte(currentVersion)), 1),
});

const serializer = {
  stringify: (data: unknown) => JSON.stringify({ version: currentVersion, ...(data as Data) }),
  /** null = the data is invalid, or from a newer version. */
  parse(text: string): Data | null {
    try {
      const { version, ...data } = versionedSchema.parse(JSON.parse(text));
      return dataSchema.parse(migrations.slice(version - 1).reduce<SavedData>((old, migrate) => migrate(old), data));
    } catch {
      return null;
    }
  },
};

export function useSavedData() {
  return useLocalStorageState<Data | null>("intereses", { defaultValue: initialData, serializer });
}

export function isInitialList(products: Product[]): boolean {
  return (
    products.length === initialProducts.length &&
    initialProducts.every((initial, index) =>
      Object.entries(initial).every(([key, value]) => products[index][key as keyof Product] === value),
    )
  );
}
