import { IDBFactory } from "fake-indexeddb";
import { afterEach, expect, test } from "vitest";
import { initialProducts } from "./initialProducts";
import { createInitialStore, isInitialList, openStore, SETTINGS_ID, type Store } from "./store";

const opened: Awaited<ReturnType<typeof openStore>>[] = [];
afterEach(() => opened.splice(0).forEach((store) => store.db.close()));

async function open(idbFactory: IDBFactory) {
  const store = await openStore(idbFactory);
  opened.push(store);
  return store;
}

const list = (store: Store) => store.products.toArray.toSorted((a, b) => a.position - b.position);

test("starts with the initial products and no total", async () => {
  const store = await open(new IDBFactory());
  expect(isInitialList(list(store))).toBe(true);
  expect(store.settings.get(SETTINGS_ID)).toMatchObject({ total: null, taxRate: 0.19 });
});

test("keeps every change after reopening", async () => {
  const idbFactory = new IDBFactory();
  const first = await open(idbFactory);
  const added = { ...initialProducts[0], id: "new", name: "Nuevo", position: 18 };
  await first.products.insert(added).when("settled");
  await first.products.update("monzo", (draft) => void (draft.active = false)).when("settled");
  await first.products.delete("indexa").when("settled");
  await first.settings.update(SETTINGS_ID, (draft) => void (draft.total = 1_234.56)).when("settled");

  const second = await open(idbFactory);
  expect(second.products.size).toBe(18);
  expect(second.products.get("new")).toMatchObject(added);
  expect(second.products.get("monzo")?.active).toBe(false);
  expect(second.products.has("indexa")).toBe(false);
  expect(second.settings.get(SETTINGS_ID)?.total).toBe(1_234.56);
  expect(isInitialList(list(second))).toBe(false);

  await second.restoreProducts();
  expect(isInitialList(list(second))).toBe(true);
});

test("an emptied list stays empty", async () => {
  const idbFactory = new IDBFactory();
  const first = await open(idbFactory);
  await first.products.delete(initialProducts.map((product) => product.id)).when("settled");
  expect((await open(idbFactory)).products.size).toBe(0);
});

test("refuses data it doesn't understand, without overwriting it", async () => {
  const idbFactory = new IDBFactory();
  const first = await open(idbFactory);
  await first.products.update("monzo", (draft) => void Object.assign(draft, { rate: "2,5" })).when("settled");
  await expect(openStore(idbFactory)).rejects.toThrow();
  expect(await first.products.utils.exportData()).toHaveLength(18);
  expect((await first.products.utils.exportData()).find((p) => p.id === "monzo")).toMatchObject({ rate: "2,5" });
});

test("rejects if the database can't be opened", async () => {
  const idbFactory = new IDBFactory();
  idbFactory.open = () => {
    throw new Error("blocked");
  };
  await expect(openStore(idbFactory)).rejects.toThrow("blocked");
});

test("works without saving", async () => {
  const store = createInitialStore();
  expect(isInitialList(list(store))).toBe(true);
  await store.products.delete("indexa").when("settled");
  await store.settings.update(SETTINGS_ID, (draft) => void (draft.total = 100)).when("settled");
  expect(store.products.has("indexa")).toBe(false);
  expect(store.settings.get(SETTINGS_ID)?.total).toBe(100);
  await store.restoreProducts();
  expect(isInitialList(list(store))).toBe(true);
  expect(isInitialList(list(createInitialStore()))).toBe(true);
});
