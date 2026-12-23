import { getAccounts } from "./accounts";
import { formatNumber, parseEuros, parseNumber, parseOptionalEuros, parsePercent, type Parsed } from "./numbers";
import { newId } from "./productJson";
import {
  MAX_TERM,
  productSchema,
  replaceAccount,
  type Account,
  type Amount,
  type Fee,
  type Plan,
  type Product,
  type Provider,
} from "./schemas";

/** By field: `rate0` is the rate of the first bracket. */
export type FormErrors = Partial<Record<string, string>>;
/** With errors, the wrong values are the text as typed. */
type FormResult<T> = { values: T; errors?: FormErrors };

/** The fields, as typed. */
export interface FeeForm {
  amount: string;
  periodicity: string;
}

/** A reference to a parameter can't be edited in the form. */
export type AmountForm = string | Exclude<Amount, number>;

export interface AccountForm {
  name: string;
  rateType: "TAE" | "TIN";
  /** Just one, from 0, if the account has a single rate. */
  brackets: { from: AmountForm; rate: string }[];
  paymentPeriodicity: string;
  min: AmountForm;
  max: AmountForm;
  fee: FeeForm;
  /** Only if the account is in a plan with a fee. */
  planFee?: FeeForm;
  taxTiming: Account["taxTiming"];
  termMonths: string;
  parameters?: Account["parameters"];
}

interface AccountValues {
  account: Account;
  /** Leave out to keep the one that the plan has. */
  planFee?: Fee | null;
}

export interface ProviderForm {
  name: string;
  plans: { id: string; name: string; fee: FeeForm }[];
}

/** One account, wherever it is, or the names and fees of a provider. */
export type ProductForm =
  | { kind: "account"; fields: AccountForm; id: string; parent?: { provider: Provider; plan: Plan } }
  | { kind: "provider"; fields: ProviderForm; provider: Provider };

const emptyAccountForm: AccountForm = {
  name: "",
  rateType: "TAE",
  brackets: [{ from: "0", rate: "" }],
  paymentPeriodicity: "12",
  min: "",
  max: "",
  fee: { amount: "", periodicity: "12" },
  taxTiming: "payment",
  termMonths: "",
};

const formatOptional = (value: number | null) => (value === null ? "" : formatNumber(value));

const toAmountForm = (amount: Amount | null): AmountForm =>
  typeof amount === "object" && amount ? amount : formatOptional(amount);

const toFeeForm = (fee: Fee | null): FeeForm => ({
  amount: formatOptional(fee && fee.amount),
  periodicity: formatNumber(fee?.periodicity ?? 12),
});

function toAccountForm(account: Account, plan?: Plan): AccountForm {
  const { name, rate, paymentPeriodicity, min, max, fee, taxTiming, termMonths, parameters } = account;
  const brackets = typeof rate.interest === "number" ? [{ from: 0, interest: rate.interest }] : rate.interest;
  return {
    name,
    rateType: rate.periodicity === 1 ? "TAE" : "TIN",
    brackets: brackets.map(({ from, interest }) => ({
      from: toAmountForm(from),
      rate: formatNumber(interest * 100),
    })),
    paymentPeriodicity: formatNumber(paymentPeriodicity),
    min: toAmountForm(min),
    max: toAmountForm(max),
    fee: toFeeForm(fee),
    planFee: plan?.fee ? toFeeForm(plan.fee) : undefined,
    taxTiming,
    termMonths: formatOptional(termMonths),
    parameters,
  };
}

function toProviderForm({ name, plans }: Provider): ProviderForm {
  return { name, plans: plans.map(({ id, name, fee }) => ({ id, name, fee: toFeeForm(fee) })) };
}

export function parsePeriodicity(text: string): Parsed {
  const value = parseNumber(text);
  return value !== null && Number.isInteger(value) && value >= 1 && value <= 365
    ? { value }
    : { error: "Escribe un número entero entre 1 y 365" };
}

function parseTerm(text: string): Parsed<number | null> {
  if (text.trim() === "") return { value: null };
  const value = parseNumber(text);
  return value !== null && Number.isInteger(value) && value >= 1 && value <= MAX_TERM
    ? { value }
    : { error: `Escribe un número entero entre 1 y ${MAX_TERM}` };
}

const parseName = (text: string): Parsed<string> =>
  text.trim() === "" ? { error: "Escribe un nombre" } : { value: text.trim() };

function createReader() {
  const errors: FormErrors = {};
  const read = <T>(key: string, text: string, parse: (text: string) => Parsed<T>): T => {
    const { value, error } = parse(text);
    if (error !== undefined) errors[key] = error;
    return (error === undefined ? value : text) as T;
  };
  const readAmount = <T>(key: string, amount: AmountForm, parse: (text: string) => Parsed<T>) =>
    typeof amount === "string" ? read(key, amount, parse) : amount;
  const readFee = (key: string, { amount, periodicity }: FeeForm): Fee | null => {
    if (amount.trim() === "" || parseEuros(amount).value === 0) return null;
    return {
      amount: read(key, amount, parseEuros),
      periodicity: read(`${key}Periodicity`, periodicity, parsePeriodicity),
    };
  };
  const finish = <T>(values: T): FormResult<T> => ({
    values,
    errors: Object.keys(errors).length > 0 ? errors : undefined,
  });
  return { errors, read, readAmount, readFee, finish };
}

function parseAccountForm(form: AccountForm, id: string): FormResult<AccountValues> {
  const { errors, read, readAmount, readFee, finish } = createReader();
  const name = read("name", form.name, parseName);
  const brackets = form.brackets.map(({ from, rate }, i) => ({
    from: i === 0 ? 0 : readAmount(`from${i}`, from, parseEuros),
    interest: read(`rate${i}`, rate, parsePercent),
  }));
  brackets.forEach(({ from }, i) => {
    const isAfter = (before: Amount) => typeof from !== "number" || typeof before !== "number" || from > before;
    if (!brackets.slice(0, i).every((before) => isAfter(before.from)))
      errors[`from${i}`] = "Tiene que ser mayor que en el tramo anterior";
  });
  const paymentPeriodicity = read("paymentPeriodicity", form.paymentPeriodicity, parsePeriodicity);
  const termMonths = read("termMonths", form.termMonths, parseTerm);
  const min = readAmount("min", form.min, parseOptionalEuros);
  const max = readAmount("max", form.max, parseOptionalEuros);
  if (typeof min === "number" && typeof max === "number" && min > max) errors.min = "No puede ser mayor que el máximo";
  return finish({
    planFee: form.planFee && readFee("planFee", form.planFee),
    account: {
      kind: "account",
      id,
      name,
      rate: {
        interest: brackets.length === 1 ? brackets[0].interest : brackets,
        periodicity: form.rateType === "TAE" ? 1 : paymentPeriodicity,
      },
      paymentPeriodicity,
      taxTiming: form.taxTiming,
      termMonths,
      min,
      max,
      fee: readFee("fee", form.fee),
      ...(form.parameters && { parameters: form.parameters }),
    },
  });
}

function parseProviderForm(form: ProviderForm, provider: Provider): FormResult<Provider> {
  const { read, readFee, finish } = createReader();
  return finish({
    ...provider,
    name: read("name", form.name, parseName),
    plans: provider.plans.map((plan, i) => ({
      ...plan,
      name: read(`name${i}`, form.plans[i].name, parseName),
      fee: readFee(`fee${i}`, form.plans[i].fee),
    })),
  });
}

export const createEmptyForm = (): ProductForm => ({ kind: "account", fields: emptyAccountForm, id: newId() });

/** With the id of an account of a provider, only that account and the fee of its plan. */
export function toProductForm(product: Product, accountId?: string): ProductForm {
  const found = getAccounts(product).find(({ account }) => account === product || account.id === accountId);
  if (found) {
    const { account, parent } = found;
    return { kind: "account", fields: toAccountForm(account, parent?.plan), id: account.id, parent };
  }
  const provider = product as Provider;
  return { kind: "provider", fields: toProviderForm(provider), provider };
}

export function parseProductForm(form: ProductForm): FormResult<Product> {
  if (form.kind === "provider") return parseProviderForm(form.fields, form.provider);
  const { values, errors } = parseAccountForm(form.fields, form.id);
  const { account, planFee } = values;
  return { values: form.parent ? replaceAccount(form.parent.provider, account, planFee) : account, errors };
}

/** False if the form would change something, like more decimals than it takes. */
export function fitsInForm(product: Product, accountId?: string): boolean {
  const { values, errors } = parseProductForm(toProductForm(product, accountId));
  const normalize = (product: Product) => JSON.stringify(productSchema.parse(product));
  return !errors && normalize(values) === normalize(product);
}
