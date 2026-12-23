import * as z from "zod/mini";
import { getAccounts } from "./accounts";
import { emptySplit, simulate, type Split, type splitMoney } from "./calc";
import { getName } from "./names";
import { formatNumber, parseOptionalEuros } from "./numbers";
import { applyParameters, getExcluded, isTermExcluded } from "./parameters";
import { describeIssues, parseProductJson, type JsonError } from "./productJson";
import { dataSchema, planSchema, productSchema, type Product } from "./schemas";
import SplitWorker from "./split.worker?worker";
import { useStore, useWarning } from "./store";
import type { Review, Tool } from "./webmcp";

const fail = (...errors: string[]) => ({ result: "error", errors });
const failWith = (errors: JsonError[]) => fail(...errors.map(({ message }) => message));
const NOT_FOUND = "No hay ningún producto con ese id. Los ids están en list_products";

/** If the browser doesn't let the app save, the change is lost when the page closes. */
const succeed = () => ({ result: useWarning.getState() ? "applied_but_not_stored" : "saved" });

function defineTool<T>(
  name: string,
  description: string,
  annotations: Tool["annotations"],
  schema: z.ZodMiniType<T>,
  run: (input: T, signal?: AbortSignal) => object | Promise<object>,
): Tool {
  return {
    name,
    description,
    annotations,
    inputSchema: z.toJSONSchema(schema, { io: "input" }),
    outputSchema: { type: "object" },
    // The browser doesn't check the input.
    async execute(input, options) {
      const parsed = schema.safeParse(input ?? {}, { reportInput: true });
      if (!parsed.success) return failWith(describeIssues(parsed.error.issues));
      if (useWarning.getState() === "unreadable") return fail("La aplicación no puede leer los datos guardados");
      return run(parsed.data, options?.signal);
    },
  };
}

/** The rows of the table, with the money of a split. */
function getRows(split: Split) {
  const state = useStore.getState();
  const excluded = getExcluded(state);
  return simulate(applyParameters(state).products, split).rows.map(({ id, product, plan, account, rate, share }) => ({
    productId: product.id,
    id,
    name: getName(product, plan, account),
    offByTerm: isTermExcluded(
      account ? [account] : getAccounts(state.products.find(({ id }) => id === product.id)!).map((it) => it.account),
      state.excludedTerm,
    ),
    enabled: ![product.id, plan?.id, account?.id].some((id) => id && excluded.includes(id)),
    netRate: rate ?? null,
    allocated: share?.allocated ?? 0,
    interest: share?.interest ?? 0,
  }));
}

async function calculateSplit(signal?: AbortSignal): Promise<Split> {
  const state = useStore.getState();
  const { products, excluded } = applyParameters(state);
  const worker = new SplitWorker();
  try {
    return await new Promise((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<Split>) => resolve(data);
      worker.onerror = () => reject(new Error("No se ha podido calcular el reparto"));
      signal?.addEventListener("abort", () => reject(signal.reason));
      worker.postMessage([products, state.total, excluded] satisfies Parameters<typeof splitMoney>);
    });
  } finally {
    worker.terminate();
  }
}

const reads = { readOnlyHint: true, untrustedContentHint: true };
const edits = { consequentialHint: true, untrustedContentHint: true };
const REVIEW = "Abre un diálogo para que el usuario lo revise, y no se guarda hasta que lo confirma";

export function createTools(review: Review): Tool[] {
  let reviewing = false;

  async function propose(product: unknown, id?: string) {
    const others = useStore.getState().products.filter((other) => other.id !== id);
    const parsed = parseProductJson(JSON.stringify(product), others);
    if (parsed.errors) return failWith(parsed.errors);
    // Also one that is closing: its event would close the new one.
    if (reviewing || document.querySelector("dialog")) {
      return fail("El usuario tiene un diálogo abierto. Espera a que lo cierre");
    }
    reviewing = true;
    const saved = await review(parsed.product, id);
    reviewing = false;
    return saved ? { ...succeed(), product: saved } : { result: "cancelled" };
  }

  const findProduct = (id: string): Product | undefined =>
    useStore.getState().products.find((product) => product.id === id);

  return [
    defineTool(
      "list_products",
      'Lista los productos de ahorro del usuario. "rows" son las filas de la tabla: cuentas o, si falta elegir el plan, el proveedor. Los parámetros con valor null los tiene que rellenar el usuario en la tabla. "offByTerm" son las filas desactivadas por "excludedTerm", que se cambia con set_excluded_term.',
      reads,
      z.strictObject({}),
      () => {
        const { products, parameters, excludedTerm } = useStore.getState();
        const rows = getRows(emptySplit);
        return {
          excludedTerm,
          products: products.map((product) => ({
            id: product.id,
            kind: product.kind,
            name: product.name,
            parameters: (product.parameters ?? []).map((it) => ({ ...it, value: parameters[it.id] ?? null })),
            rows: rows
              .filter(({ productId }) => productId === product.id)
              .map(({ id, name, enabled, offByTerm }) => ({ id, name, enabled, offByTerm })),
          })),
        };
      },
    ),
    defineTool(
      "get_product",
      "Devuelve la definición completa de un producto, con el formato que usa replace_product.",
      reads,
      z.strictObject({ id: z.string() }),
      ({ id }) => {
        const product = findProduct(id);
        return product ? { product } : fail(NOT_FOUND);
      },
    ),
    defineTool(
      "add_product",
      `Propone un producto nuevo: una cuenta, un depósito o un proveedor con planes. ${REVIEW}.`,
      edits,
      z.strictObject({ product: productSchema }),
      ({ product }) => propose(product),
    ),
    defineTool(
      "replace_product",
      `Propone cambiar un producto entero por otra versión. Parte de get_product y conserva los ids. ${REVIEW}.`,
      edits,
      z.strictObject({ id: z.string(), product: productSchema }),
      ({ id, product }) => (findProduct(id) ? propose(product, id) : fail(NOT_FOUND)),
    ),
    defineTool(
      "save_plan",
      `Propone añadir un plan a un proveedor o, si ya tiene uno con ese id, reemplazarlo. ${REVIEW}.`,
      edits,
      z.strictObject({ providerId: z.string(), plan: planSchema }),
      ({ providerId, plan }) => {
        const provider = findProduct(providerId);
        if (provider?.kind !== "provider") return fail("No hay ningún proveedor con ese id");
        const plans = provider.plans.some(({ id }) => id === plan.id)
          ? provider.plans.map((old) => (old.id === plan.id ? plan : old))
          : [...provider.plans, plan];
        return propose({ ...provider, plans }, providerId);
      },
    ),
    defineTool(
      "get_split",
      'Calcula el reparto del dinero total que más interés da, en euros. "interest" es el interés neto de un año: el total descuenta las comisiones ("fees") y el de cada fila no. "netRate" es la TAE neta en tanto por uno, o null si falta un dato. "total" es null si el usuario no lo ha escrito.',
      reads,
      z.strictObject({}),
      async (_input, signal) => {
        const split = await calculateSplit(signal);
        const { total, interest, fees, allocated, unallocated, optimal } = split;
        return { total, interest, fees, allocated, unallocated, optimal, rows: getRows(split) };
      },
    ),
    defineTool(
      "set_total",
      "Cambia el dinero total que se reparte, en euros. null lo deja en blanco.",
      {},
      z.strictObject({ total: dataSchema.shape.total }),
      ({ total }) => {
        const parsed = parseOptionalEuros(total === null ? "" : formatNumber(total));
        if (parsed.error !== undefined) return fail(parsed.error);
        // While it has the focus, the field keeps its text.
        document.querySelector<HTMLElement>(".setting input:focus")?.blur();
        useStore.getState().setTotal(parsed.value);
        return { ...succeed(), total: parsed.value };
      },
    ),
    defineTool(
      "set_excluded_term",
      "Desactiva los productos que bloquean el dinero ese número de meses o más, sin cambiar los que el usuario ha desactivado uno a uno. null no desactiva ninguno por su plazo.",
      {},
      z.strictObject({ months: dataSchema.shape.excludedTerm }),
      ({ months }) => {
        useStore.getState().setExcludedTerm(months);
        return succeed();
      },
    ),
    defineTool(
      "toggle_product",
      "Activa o desactiva un producto, con todas sus filas, o una sola fila. Los ids están en list_products.",
      {},
      z.strictObject({ id: z.string(), enabled: z.boolean() }),
      ({ id, enabled }) => {
        const rows = getRows(emptySplit).filter((row) => row.id === id || row.productId === id);
        if (rows.length === 0) return fail(NOT_FOUND);
        const switchable = rows.filter(({ offByTerm }) => !offByTerm);
        if (enabled && switchable.length === 0) {
          return fail("Está desactivado por su plazo. Se cambia con set_excluded_term");
        }
        for (const row of switchable) if (row.enabled !== enabled) useStore.getState().toggle(row.id);
        return succeed();
      },
    ),
  ];
}
