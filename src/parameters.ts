import { getAccounts, hasPlanChoice } from "./accounts";
import { getActiveAccounts } from "./calc";
import { parseOptionalEuros, type Parsed } from "./numbers";
import {
  getReferences,
  mapAccounts,
  type Account,
  type Amount,
  type Data,
  type Parameter,
  type Plan,
  type Product,
} from "./schemas";

type Values = Data["parameters"];
type Settings = Pick<Data, "products" | "parameters" | "excluded" | "excludedTerm">;

function getChosenPlan(product: Product, values: Values): Plan | undefined {
  const choice = product.parameters?.find(({ kind }) => kind === "plan");
  return product.kind === "provider" && choice ? product.plans.find(({ id }) => id === values[choice.id]) : undefined;
}

const isChoiceMissing = (product: Product, values: Values) => hasPlanChoice(product) && !getChosenPlan(product, values);

/** True if every account locks the money for as long as the user doesn't want, or more. */
export const isTermExcluded = (accounts: Account[], excludedTerm: number | null) =>
  excludedTerm !== null &&
  accounts.length > 0 &&
  accounts.every(({ termMonths }) => termMonths !== null && termMonths >= excludedTerm);

/** What the user turned off, by itself or by its term, and, where they choose the plan, the other plans. */
export function getExcluded({ products, parameters, excluded, excludedTerm }: Settings) {
  const byTerm = products.flatMap((product) => {
    const accounts = getAccounts(product).map(({ account }) => account);
    const locked = accounts.filter((account) => isTermExcluded([account], excludedTerm));
    // Until the user chooses the plan, the only row is the provider's.
    return [...(isTermExcluded(accounts, excludedTerm) ? [product.id] : []), ...locked.map(({ id }) => id)];
  });
  const byUser = products.reduce((excluded, product) => {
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
  return [...byUser, ...byTerm];
}

/**
 * The data for the split and the table: values instead of references and, where the user chooses the plan, only
 * that one, or none yet. The accounts that need a missing value are excluded.
 */
export function applyParameters(data: Settings) {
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
export function getMissing(product: Product, { parameters, excluded, excludedTerm }: Omit<Settings, "products">) {
  const active = getActiveAccounts(
    [fillIn(product, parameters)],
    getExcluded({ products: [product], parameters, excluded, excludedTerm }),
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
    const { min, max } = account;
    if (isIt(min) && getValue(max).some((max) => value > max)) return "No puede ser mayor que el máximo";
    if (isIt(max) && getValue(min).some((min) => value < min)) return "No puede ser menor que el mínimo";
  }
  return undefined;
}
