import { formatNumber, parseEuros, parseNumber, parseOptionalEuros, parsePercent, type Parsed } from "./numbers";
import type { Account, Fee, Provider } from "./schemas";

/** By field: `rate0` is the rate of the first bracket. */
export type FormErrors = Partial<Record<string, string>>;
type FormResult<T> = { values: T; errors?: undefined } | { values?: undefined; errors: FormErrors };

/** The fields, as typed. */
export interface FeeForm {
  amount: string;
  periodicity: string;
}

export interface AccountForm {
  name: string;
  rateType: "TAE" | "TIN";
  /** Just one, from 0, if the account has a single rate. */
  brackets: { from: string; rate: string }[];
  paymentPeriodicity: string;
  min: string;
  max: string;
  fee: FeeForm;
  taxTiming: Account["taxTiming"];
}

export type AccountValues = Omit<Account, "id">;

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
  taxTiming: "year",
};

const formatOptional = (value: number | null) => (value === null ? "" : formatNumber(value));

const toFeeForm = (fee: Fee | null): FeeForm => ({
  amount: formatOptional(fee && fee.amount),
  periodicity: formatNumber(fee?.periodicity ?? 12),
});

export function toAccountForm({ name, rate, paymentPeriodicity, min, max, fee, taxTiming }: Account): AccountForm {
  const brackets = typeof rate.interest === "number" ? [{ from: 0, interest: rate.interest }] : rate.interest;
  return {
    name,
    rateType: rate.periodicity === 1 ? "TAE" : "TIN",
    brackets: brackets.map(({ from, interest }) => ({
      from: formatNumber(from),
      rate: formatNumber(interest * 100),
    })),
    paymentPeriodicity: formatNumber(paymentPeriodicity),
    min: formatOptional(min),
    max: formatOptional(max),
    fee: toFeeForm(fee),
    taxTiming,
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
  const readFee = (key: string, { amount, periodicity }: FeeForm): Fee | null => {
    const parsed = parseEuros(amount.trim() === "" ? "0" : amount);
    if (parsed.value === 0) return null;
    return { amount: read(key, parsed), periodicity: read(`${key}Periodicity`, parsePeriodicity(periodicity)) };
  };
  const finish = <T>(values: T): FormResult<T> => (Object.keys(errors).length > 0 ? { errors } : { values });
  return { errors, read, readFee, finish };
}

export function parseAccountForm(form: AccountForm): FormResult<AccountValues> {
  const { errors, read, readFee, finish } = createReader();
  const name = read("name", parseName(form.name));
  const brackets = form.brackets.map(({ from, rate }, i) => ({
    from: i === 0 ? 0 : read(`from${i}`, parseEuros(from)),
    interest: read(`rate${i}`, parsePercent(rate)),
  }));
  brackets.forEach(({ from }, i) => {
    if (i > 0 && from <= brackets[i - 1].from) errors[`from${i}`] = "Tiene que ser mayor que en el tramo anterior";
  });
  const paymentPeriodicity = read("paymentPeriodicity", parsePeriodicity(form.paymentPeriodicity));
  const min = read("min", parseOptionalEuros(form.min));
  const max = read("max", parseOptionalEuros(form.max));
  if (min && max && min > max) errors.min = "No puede ser mayor que el máximo";
  return finish({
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
