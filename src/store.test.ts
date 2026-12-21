import { IDBFactory } from "fake-indexeddb";
import { afterEach, expect, test } from "vitest";
import { initialProducts } from "./initialProducts";
import { isInitialList, LEGACY_KEY, openStore, SETTINGS_ID, withPositions, type Store } from "./store";

const opened: Store[] = [];
afterEach(() => opened.splice(0).forEach((store) => store.db.close()));

async function open(options: Parameters<typeof openStore>[0]) {
  const store = await openStore(options);
  opened.push(store);
  return store;
}

const list = (store: Store) => store.products.toArray.toSorted((a, b) => a.position - b.position);

function legacyStorage(value: unknown) {
  const items = new Map([[LEGACY_KEY, typeof value === "string" ? value : JSON.stringify(value)]]);
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    removeItem: (key: string) => void items.delete(key),
  };
}

test("starts with the initial products and no total", async () => {
  const store = await open({ idbFactory: new IDBFactory() });
  expect(isInitialList(list(store))).toBe(true);
  expect(store.settings.get(SETTINGS_ID)).toMatchObject({ total: null, taxRate: 0.19 });
});

test("keeps every change after reopening", async () => {
  const idbFactory = new IDBFactory();
  const first = await open({ idbFactory });
  const added = { ...initialProducts[0], id: "new", name: "Nuevo", position: 18 };
  await first.products.insert(added).when("settled");
  await first.products.update("monzo", (draft) => void (draft.active = false)).when("settled");
  await first.products.delete("indexa").when("settled");
  await first.settings.update(SETTINGS_ID, (draft) => void (draft.total = 1_234.56)).when("settled");

  const second = await open({ idbFactory });
  expect(second.products.size).toBe(18);
  expect(second.products.get("new")).toMatchObject(added);
  expect(second.products.get("monzo")?.active).toBe(false);
  expect(second.products.has("indexa")).toBe(false);
  expect(second.settings.get(SETTINGS_ID)?.total).toBe(1_234.56);
  expect(isInitialList(list(second))).toBe(false);

  await second.products.utils.importData(withPositions(initialProducts));
  expect(isInitialList(list(second))).toBe(true);
});

test("an emptied list stays empty", async () => {
  const idbFactory = new IDBFactory();
  const first = await open({ idbFactory });
  await first.products.delete(initialProducts.map((product) => product.id)).when("settled");
  expect((await open({ idbFactory })).products.size).toBe(0);
});

test("imports the localStorage version once", async () => {
  const idbFactory = new IDBFactory();
  const products = [{ ...initialProducts[3], name: "Mío" }, initialProducts[0]];
  const legacy = legacyStorage({ total: 5_000, taxRate: 0.21, products });

  const first = await open({ idbFactory, legacyStorage: legacy });
  expect(list(first)).toMatchObject(products);
  expect(first.settings.get(SETTINGS_ID)).toMatchObject({ total: 5_000, taxRate: 0.21 });
  expect(legacy.items.size).toBe(0);

  const again = legacyStorage({ total: 1, taxRate: 0, products: [] });
  const second = await open({ idbFactory, legacyStorage: again });
  expect(second.products.size).toBe(2);
  expect(again.items.size).toBe(1);
});

test.each(["{", "[]", { total: 0, taxRate: 0.19, products: [] }, { total: 5, taxRate: 0.19, products: [{ id: "x" }] }])(
  "leaves unreadable localStorage data alone: %j",
  async (value) => {
    const legacy = legacyStorage(value);
    const store = await open({ idbFactory: new IDBFactory(), legacyStorage: legacy });
    expect(isInitialList(list(store))).toBe(true);
    expect(legacy.items.size).toBe(1);
  },
);

test("refuses data it doesn't understand, without overwriting it", async () => {
  const idbFactory = new IDBFactory();
  const first = await open({ idbFactory });
  await first.products.update("monzo", (draft) => void Object.assign(draft, { rate: "2,5" })).when("settled");
  await expect(openStore({ idbFactory })).rejects.toThrow();
  expect(await first.products.utils.exportData()).toHaveLength(18);
  expect((await first.products.utils.exportData()).find((p) => p.id === "monzo")).toMatchObject({ rate: "2,5" });
});

test("rejects if the database can't be opened", async () => {
  const idbFactory = new IDBFactory();
  idbFactory.open = () => {
    throw new Error("blocked");
  };
  await expect(openStore({ idbFactory })).rejects.toThrow("blocked");
});
