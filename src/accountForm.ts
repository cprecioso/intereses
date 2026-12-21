import { formatNumber, parseEuros, parseNumber, parseOptionalEuros, parsePercent, type Parsed } from "./numbers";
import type { Account, Amount, Fee, Plan, Provider } from "./schemas";

/** By field: `rate0` is the rate of the first bracket. */
export type FormErrors = Partial<Record<string, string>>;
type FormResult<T> = { values: T; errors?: undefined } | { values?: undefined; errors: FormErrors };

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
  parameters?: Account["parameters"];
}

export interface AccountValues {
  account: Omit<Account, "id">;
  /** Leave out to keep the one that the plan has. */
  planFee?: Fee | null;
}

export interface ProviderForm {
  name: string;
  plans: { id: string; name: string; fee: FeeForm }[];
}

export const emptyAccountForm: AccountForm = {
  name: "",
  rateType: "TAE",
  brackets: [{ from: "0", rate: "" }],
  paymentPeriodicity: "12",
  min: "",
  max: "",
  fee: { amount: "", periodicity: "12" },
  taxTiming: "payment",
};

const formatOptional = (value: number | null) => (value === null ? "" : formatNumber(value));

const toAmountForm = (amount: Amount | null): AmountForm =>
  typeof amount === "object" && amount ? amount : formatOptional(amount);

const toFeeForm = (fee: Fee | null): FeeForm => ({
  amount: formatOptional(fee && fee.amount),
  periodicity: formatNumber(fee?.periodicity ?? 12),
});

export function toAccountForm(account: Account, plan?: Plan): AccountForm {
  const { name, rate, paymentPeriodicity, min, max, fee, taxTiming, parameters } = account;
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
    parameters,
  };
}

export function toProviderForm({ name, plans }: Provider): ProviderForm {
  return { name, plans: plans.map(({ id, name, fee }) => ({ id, name, fee: toFeeForm(fee) })) };
}

export function parsePeriodicity(text: string): Parsed {
  const value = parseNumber(text);
  return value !== null && Number.isInteger(value) && value >= 1 && value <= 365
    ? { value }
    : { error: "Escribe un número entero entre 1 y 365" };
}

const parseName = (text: string): Parsed<string> =>
  text.trim() === "" ? { error: "Escribe un nombre" } : { value: text.trim() };

/** Collects the errors. While there is any, what it returns can't be used. */
function createReader() {
  const errors: FormErrors = {};
  const read = <T>(key: string, { value, error }: Parsed<T>): T => {
    if (error !== undefined) errors[key] = error;
    return value as T;
  };
  const readAmount = <T>(key: string, amount: AmountForm, parse: (text: string) => Parsed<T>) =>
    typeof amount === "string" ? read(key, parse(amount)) : amount;
  const readFee = (key: string, { amount, periodicity }: FeeForm): Fee | null => {
    const parsed = parseEuros(amount.trim() === "" ? "0" : amount);
    if (parsed.value === 0) return null;
    return { amount: read(key, parsed), periodicity: read(`${key}Periodicity`, parsePeriodicity(periodicity)) };
  };
  const finish = <T>(values: T): FormResult<T> => (Object.keys(errors).length > 0 ? { errors } : { values });
  return { errors, read, readAmount, readFee, finish };
}

export function parseAccountForm(form: AccountForm): FormResult<AccountValues> {
  const { errors, read, readAmount, readFee, finish } = createReader();
  const name = read("name", parseName(form.name));
  const brackets = form.brackets.map(({ from, rate }, i) => ({
    from: i === 0 ? 0 : readAmount(`from${i}`, from, parseEuros),
    interest: read(`rate${i}`, parsePercent(rate)),
  }));
  brackets.forEach(({ from }, i) => {
    const isAfter = (before: Amount) => typeof from !== "number" || typeof before !== "number" || from > before;
    if (!brackets.slice(0, i).every((before) => isAfter(before.from)))
      errors[`from${i}`] = "Tiene que ser mayor que en el tramo anterior";
  });
  const paymentPeriodicity = read("paymentPeriodicity", parsePeriodicity(form.paymentPeriodicity));
  const min = readAmount("min", form.min, parseOptionalEuros);
  const max = readAmount("max", form.max, parseOptionalEuros);
  if (typeof min === "number" && typeof max === "number" && min > max) errors.min = "No puede ser mayor que el máximo";
  return finish({
    planFee: form.planFee && readFee("planFee", form.planFee),
    account: {
      kind: "account",
      name,
      rate: {
        interest: brackets.length === 1 ? brackets[0].interest : brackets,
        periodicity: form.rateType === "TAE" ? 1 : paymentPeriodicity,
      },
      paymentPeriodicity,
      taxTiming: form.taxTiming,
      min,
      max,
      fee: readFee("fee", form.fee),
      parameters: form.parameters,
    },
  });
}

export function parseProviderForm(form: ProviderForm, provider: Provider): FormResult<Provider> {
  const { read, readFee, finish } = createReader();
  return finish({
    ...provider,
    name: read("name", parseName(form.name)),
    plans: provider.plans.map((plan, i) => ({
      ...plan,
      name: read(`name${i}`, parseName(form.plans[i].name)),
      fee: readFee(`fee${i}`, form.plans[i].fee),
    })),
  });
}
