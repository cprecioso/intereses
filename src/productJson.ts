import * as z from "zod/mini";
import { es } from "zod/locales";
import { findRepeatedId, productSchema, type Fee, type Product } from "./schemas";

z.config(es());

export const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export interface JsonError {
  message: string;
  path: PropertyKey[];
  /** The repeated, missing or unused id, if that's the problem. The path doesn't say where it is. */
  id?: string;
}

type ParsedJson = { product: Product; errors?: undefined } | { product?: undefined; errors: JsonError[] };

export function parseProductJson(text: string, otherProducts: Product[]): ParsedJson {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    const [, line, column] = /line (\d+) column (\d+)/.exec(String(error)) ?? [];
    const place = line ? ` Mira la línea ${line}, columna ${column}.` : "";
    const message = `No es un JSON válido: revisa las comas, las comillas y las llaves.${place}`;
    return { errors: [{ message, path: [] }] };
  }
  const result = productSchema.safeParse(data, { reportInput: true });
  if (!result.success) return { errors: describeIssues(result.error.issues) };
  const repeated = findRepeatedId([...otherProducts, result.data]);
  if (repeated !== undefined) {
    const message = `El id "${repeated}" está repetido: cada uno tiene que ser distinto`;
    return { errors: [{ message, path: [], id: repeated }] };
  }
  return { product: result.data };
}

export function describeIssues(issues: z.core.$ZodIssue[]): JsonError[] {
  return issues.flatMap(flattenUnion).map((issue) => {
    const { path, message, input } = issue;
    const text = input === undefined ? "Falta este campo" : message;
    return {
      message: path.length === 0 ? text : `${z.core.toDotPath(path)}: ${text}`,
      path: issue.code === "unrecognized_keys" ? [...path, issue.keys[0]] : path,
      id: issue.code === "custom" ? issue.params?.id : undefined,
    };
  });
}

/** If one of the options of a union fits except for something inside it, that's the problem. */
function flattenUnion(issue: z.core.$ZodIssue): z.core.$ZodIssue[] {
  if (issue.code !== "invalid_union") return [issue];
  const closest = issue.errors.find((issues) => issues.some(({ path }) => path.length > 0));
  if (!closest) return [issue];
  return closest.flatMap((inner) => flattenUnion({ ...inner, path: [...issue.path, ...inner.path] }));
}

export const toJson = (product: Product) => JSON.stringify(product, null, 2);

/** From an AI's answer, which can have more text around. If it can't be read, it's given as it is, to be fixed. */
export function extractJson(answer: string): string | undefined {
  const blocks = [...answer.matchAll(/```.*\n([^]*?)```/g)].map(([, block]) => block);
  const longestFirst = blocks.sort((a, b) => b.length - a.length);
  const candidates = [...longestFirst, answer.slice(answer.indexOf("{"), answer.lastIndexOf("}") + 1)].filter((text) =>
    text.includes("{"),
  );
  for (const candidate of candidates) {
    try {
      return JSON.stringify(JSON.parse(candidate), null, 2);
    } catch {
      // Maybe the next one.
    }
  }
  return candidates[0];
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
        termMonths: null,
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
