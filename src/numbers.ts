import type { Amount } from "./schemas";

const euros = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
  useGrouping: "always",
  signDisplay: "negative",
});
/** Without cents if there are none. */
const shortEuros = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
  useGrouping: "always",
  trailingZeroDisplay: "stripIfInteger",
});
const percent = new Intl.NumberFormat("es-ES", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: "negative",
});
const plain = new Intl.NumberFormat("es-ES", {
  useGrouping: "always",
  maximumFractionDigits: 8,
});

export const formatEuros = (value: number) => euros.format(value);
export function formatLimits(min: Amount | null, max: Amount | null): string {
  if (typeof max === "object" && max) return "Falta el máximo";
  if (typeof min === "object" && min) return "Falta el mínimo";
  if (min === null) return max === null ? "Sin límite" : `Hasta ${shortEuros.format(max)}`;
  if (max === null) return `Desde ${shortEuros.format(min)}`;
  return min === max ? shortEuros.format(max) : shortEuros.formatRange(min, max);
}
export const formatPercent = (fraction: number) => percent.format(fraction);
/** "1,52-3,16 %", or a single percentage if both look the same. */
export function formatPercentRange(from: number, to: number): string {
  return formatPercent(from) === formatPercent(to) ? formatPercent(from) : percent.formatRange(from, to);
}

/** For text fields: every decimal, no unit. */
export const formatNumber = (value: number) => plain.format(value);

/**
 * Reads a non-negative number in Spanish format: "10.000", "1.234,56", "3,93 %".
 * Digits added to a grouped number can leave its dots out of place: "2345.678".
 * Returns null if it isn't one. "3.5" is rejected rather than guessed at.
 */
export function parseNumber(text: string): number | null {
  const digits = text.replace(/[€%]\s*$/, "").trim();
  if (!/^(\d+|[1-9]\d*([.\s]\d{3,})+)?(,\d*)?$/.test(digits) || !/\d/.test(digits)) return null;
  return Number(digits.replace(/[.\s]/g, "").replace(",", "."));
}

export type Parsed<T = number> = { value: T; error?: undefined } | { value?: undefined; error: string };

const NOT_A_NUMBER = "Escribe un número, con coma para los decimales. Por ejemplo: 1.234,56";
const MAX_EUROS = 1_000_000_000;

export function parseEuros(text: string): Parsed {
  const value = parseNumber(text);
  if (value === null) return { error: NOT_A_NUMBER };
  if (value > MAX_EUROS) return { error: `El máximo es ${formatNumber(MAX_EUROS)} €` };
  return { value: Math.round(value * 100) / 100 };
}

function parsePositiveEuros(text: string): Parsed {
  const parsed = parseEuros(text);
  return parsed.value === 0 ? { error: "Escribe una cantidad mayor que 0" } : parsed;
}

/** For fields where blank is a valid answer. */
export function parseOptionalEuros(text: string): Parsed<number | null> {
  return text.trim() === "" ? { value: null } : parsePositiveEuros(text);
}

/** Reads "3,93" as the fraction 0.0393. */
export function parsePercent(text: string): Parsed {
  const value = parseNumber(text);
  if (value === null) return { error: "Escribe un porcentaje, con coma para los decimales. Por ejemplo: 3,93" };
  if (value > 100) return { error: "El porcentaje no puede pasar de 100" };
  // With the decimals of `formatNumber`. Without rounding, 2.6 / 100 is 0.026000000000000002.
  return { value: Math.round(value * 1e8) / 1e10 };
}
