import * as z from "zod/mini";
import { es } from "zod/locales";
import { findRepeatedId, productSchema, type Fee, type Product } from "./schemas";

z.config(es());

export const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

type ParsedJson = { product: Product; errors?: undefined } | { product?: undefined; errors: string[] };

export function parseProductJson(text: string, otherProducts: Product[]): ParsedJson {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    const [, line, column] = /line (\d+) column (\d+)/.exec(String(error)) ?? [];
    const place = line ? ` Mira la línea ${line}, columna ${column}.` : "";
    return { errors: [`No es un JSON válido: revisa las comas, las comillas y las llaves.${place}`] };
  }
  const result = productSchema.safeParse(data, { reportInput: true });
  if (!result.success) return { errors: result.error.issues.map(describeIssue) };
  const repeated = findRepeatedId([...otherProducts, result.data]);
  if (repeated !== undefined) return { errors: [`El id "${repeated}" está repetido: cada uno tiene que ser distinto`] };
  return { product: result.data };
}

export function describeIssue({ path, message, input }: z.core.$ZodIssue): string {
  const text = input === undefined ? "Falta este campo" : message;
  return path.length === 0 ? text : `${z.core.toDotPath(path)}: ${text}`;
}

/** An example to start from. */
export function createProviderExample(): Product {
  const createPlan = (name: string, interest: number, fee: Fee | null) => ({
    id: newId(),
    name,
    fee,
    accounts: [
      {
        kind: "account" as const,
        id: newId(),
        name: "Cuenta",
        rate: { interest, periodicity: 1 },
        paymentPeriodicity: 12,
        taxTiming: "payment" as const,
        min: null,
        max: null,
        fee: null,
      },
    ],
  });
  return {
    kind: "provider",
    id: newId(),
    name: "Mi banco",
    plans: [createPlan("Gratis", 0.01, null), createPlan("Premium", 0.02, { amount: 5, periodicity: 12 })],
  };
}
