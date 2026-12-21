import { getActiveAccounts } from "./calc";
import { formatNumber, parseOptionalEuros, type Parsed } from "./numbers";
import {
  getAccounts,
  getReferences,
  hasPlanChoice,
  mapAccounts,
  type Amount,
  type Data,
  type Parameter,
  type Plan,
  type Product,
} from "./schemas";

type Values = Data["parameters"];

function getChosenPlan(product: Product, values: Values): Plan | undefined {
  const choice = product.parameters?.find(({ kind }) => kind === "plan");
  return product.kind === "provider" && choice ? product.plans.find(({ id }) => id === values[choice.id]) : undefined;
}

const isChoiceMissing = (product: Product, values: Values) => hasPlanChoice(product) && !getChosenPlan(product, values);

/** What the user turned off and, where they choose the plan, the other plans. */
export function getExcluded({ products, parameters, excluded }: Pick<Data, "products" | "parameters" | "excluded">) {
  return products.reduce((excluded, product) => {
    if (product.kind === "account" || !hasPlanChoice(product)) return excluded;
    const chosen = getChosenPlan(product, parameters);
    // These have no switch, so the user couldn't turn them on again.
    const withoutSwitch = product.plans.flatMap(({ id, accounts }) =>
      accounts.length === 1 ? [id, accounts[0].id] : [id],
    );
    return [
      ...excluded.filter((id) => !withoutSwitch.includes(id)),
      ...product.plans.filter((plan) => chosen && plan !== chosen).map(({ id }) => id),
    ];
  }, excluded);
}

/**
 * The data for the split and the table: values instead of references and, where the user chooses the plan, only
 * that one, or none yet. The accounts that need a missing value are excluded.
 */
export function applyParameters(data: Pick<Data, "products" | "parameters" | "excluded">) {
  const products = data.products.map((saved) => {
    const product = fillIn(saved, data.parameters);
    if (product.kind === "account" || !hasPlanChoice(product)) return product;
    const chosen = getChosenPlan(product, data.parameters);
    return { ...product, plans: chosen ? [chosen] : [] };
  });
  const unusable = products
    .flatMap(getAccounts)
    .filter(({ account }) => getReferences(account).length > 0)
    .map(({ account }) => account.id);
  return { products, excluded: [...getExcluded(data), ...unusable] };
}

/** The ones that the active accounts of a product need, and have no value or a wrong one. */
export function getMissing(product: Product, { parameters, excluded }: Pick<Data, "parameters" | "excluded">) {
  const active = getActiveAccounts(
    [fillIn(product, parameters)],
    getExcluded({ products: [product], parameters, excluded }),
  );
  return (product.parameters ?? []).filter(({ kind, id }: Parameter) =>
    kind === "plan"
      ? active.length > 0 && isChoiceMissing(product, parameters)
      : active.some(({ account }) => getReferences(account).includes(id)),
  );
}

export function parseParameter(text: string, id: string, product: Product, values: Values): Parsed<number | null> {
  const parsed = parseOptionalEuros(text);
  const error = parsed.value ? findConflict(id, product, { ...values, [id]: parsed.value }) : undefined;
  return error === undefined ? parsed : { error };
}

/** Leaves the references whose value is missing or wrong. */
export function fillIn(product: Product, values: Values): Product {
  const fill = <T extends Amount | null>(amount: T) => {
    if (typeof amount !== "object" || amount === null) return amount;
    const value = values[amount.parameter];
    return typeof value === "number" && !findConflict(amount.parameter, product, values) ? value : amount;
  };
  return mapAccounts(product, (account) => ({
    ...account,
    rate: {
      ...account.rate,
      interest:
        typeof account.rate.interest === "number"
          ? account.rate.interest
          : account.rate.interest.map((bracket) => ({ ...bracket, from: fill(bracket.from) })),
    },
    min: fill(account.min),
    max: fill(account.max),
  }));
}

/** Why the value of an amount parameter can't be used with the other amounts of its product. */
function findConflict(id: string, product: Product, values: Values): string | undefined {
  const isIt = (amount: Amount | null) => typeof amount === "object" && amount?.parameter === id;
  const getValue = (amount: Amount | null) => {
    const value = typeof amount === "object" && amount ? values[amount.parameter] : amount;
    return typeof value === "number" ? [value] : [];
  };
  const value = Number(values[id]);
  for (const { account } of getAccounts(product)) {
    const { rate, min, max } = account;
    const starts = typeof rate.interest === "number" ? [] : rate.interest.map(({ from }) => from);
    const index = starts.findIndex(isIt);
    if (index >= 0) {
      const before = Math.max(...starts.slice(0, index).flatMap(getValue));
      const after = Math.min(...starts.slice(index + 1).flatMap(getValue));
      if (value <= before) return `Tiene que ser mayor que ${formatNumber(before)} €, donde empieza el tramo anterior`;
      if (value >= after) return `Tiene que ser menor que ${formatNumber(after)} €, donde empieza el tramo siguiente`;
    }
    if (isIt(min) && getValue(max).some((max) => value > max)) return "No puede ser mayor que el máximo";
    if (isIt(max) && getValue(min).some((min) => value < min)) return "No puede ser menor que el mínimo";
  }
  return undefined;
}
