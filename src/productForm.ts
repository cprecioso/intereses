import { formatNumber, parseEuros, parseNumber, parseOptionalEuros, parsePercent, type Parsed } from "./numbers";
import type { Product } from "./schemas";

/** The editor's fields, as typed. */
export interface ProductForm {
  name: string;
  rateType: Product["rateType"];
  rate: string;
  paymentsPerYear: string;
  max: string;
  monthlyFee: string;
  yearlyFee: string;
  taxTiming: Product["taxTiming"];
}

export type FormErrors = Partial<Record<keyof ProductForm, string>>;
export type FormValues = Omit<Product, "id" | "active">;

export const emptyForm: ProductForm = {
  name: "",
  rateType: "TAE",
  rate: "",
  paymentsPerYear: "12",
  max: "",
  monthlyFee: "",
  yearlyFee: "",
  taxTiming: "year",
};

export function toForm(product: Product): ProductForm {
  return {
    name: product.name,
    rateType: product.rateType,
    rate: formatNumber(product.rate * 100),
    paymentsPerYear: formatNumber(product.paymentsPerYear),
    max: product.max === null ? "" : formatNumber(product.max),
    monthlyFee: product.monthlyFee === 0 ? "" : formatNumber(product.monthlyFee),
    yearlyFee: product.yearlyFee === 0 ? "" : formatNumber(product.yearlyFee),
    taxTiming: product.taxTiming,
  };
}

export function parsePaymentsPerYear(text: string): Parsed {
  const value = parseNumber(text);
  return value !== null && Number.isInteger(value) && value >= 1 && value <= 365
    ? { value }
    : { error: "Escribe un número entero entre 1 y 365" };
}

export function parseForm(form: ProductForm): { values: FormValues } | { errors: FormErrors } {
  const name = form.name.trim();
  const rate = parsePercent(form.rate);
  const paymentsPerYear = parsePaymentsPerYear(form.paymentsPerYear);
  const max = parseOptionalEuros(form.max);
  const monthlyFee = isBlank(form.monthlyFee) ? { value: 0 } : parseEuros(form.monthlyFee);
  const yearlyFee = isBlank(form.yearlyFee) ? { value: 0 } : parseEuros(form.yearlyFee);

  if (
    name === "" ||
    rate.value === undefined ||
    paymentsPerYear.value === undefined ||
    max.value === undefined ||
    monthlyFee.value === undefined ||
    yearlyFee.value === undefined
  ) {
    return {
      errors: {
        name: name === "" ? "Escribe un nombre" : undefined,
        rate: rate.error,
        paymentsPerYear: paymentsPerYear.error,
        max: max.error,
        monthlyFee: "error" in monthlyFee ? monthlyFee.error : undefined,
        yearlyFee: "error" in yearlyFee ? yearlyFee.error : undefined,
      },
    };
  }

  return {
    values: {
      name,
      rateType: form.rateType,
      rate: rate.value,
      paymentsPerYear: paymentsPerYear.value,
      max: max.value,
      monthlyFee: monthlyFee.value,
      yearlyFee: yearlyFee.value,
      taxTiming: form.taxTiming,
    },
  };
}

const isBlank = (text: string) => text.trim() === "";
