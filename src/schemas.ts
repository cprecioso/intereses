import * as z from "zod/mini";

const text = z.string().check(z.minLength(1));
const euros = z.number().check(z.gt(0));
const eurosOrNone = z.nullable(euros);
/** Fraction: 0.04 is 4 %. */
const fraction = z.number().check(z.gte(0), z.lte(1));
/** Times per year: 1 yearly, 12 monthly, 52 weekly, 365 daily. */
const periodicity = z.int().check(z.gte(1), z.lte(365));

/** Marginal, like tax brackets: applies to the money from here to the next one. */
const bracketSchema = z.strictObject({
  from: z.number().check(z.gte(0)),
  interest: fraction,
});

const bracketsSchema = z.array(bracketSchema).check(
  z.minLength(1),
  z.refine((all) => all.every(({ from }, i) => (i === 0 ? from === 0 : from > all[i - 1].from)), {
    error: 'El primer tramo tiene que empezar en 0 y cada "from" ser mayor que el anterior',
  }),
);

/** The rate as quoted. A TAE has periodicity 1. A TIN has the account's payment periodicity. */
const rateSchema = z.strictObject({
  interest: z.union([fraction, bracketsSchema], {
    error: 'Tiene que ser un número entre 0 y 1, o una lista de tramos con "from" e "interest"',
  }),
  periodicity,
});

const feeSchema = z.strictObject({ amount: euros, periodicity });

const accountSchema = z
  .strictObject({
    kind: z.literal("account"),
    id: text,
    name: text,
    rate: rateSchema,
    /** How often interest is paid, whatever the periodicity of the quoted rate. */
    paymentPeriodicity: periodicity,
    /** Tax withheld at every payment (before compounding) or once a year. */
    taxTiming: z.enum(["payment", "year"]),
    /** It holds nothing, or at least this. null = no minimum. */
    min: eurosOrNone,
    /** null = no limit. */
    max: eurosOrNone,
    fee: z.nullable(feeSchema),
  })
  .check(
    z.refine(({ min, max }) => min === null || max === null || min <= max, {
      error: "No puede ser mayor que el máximo",
      path: ["min"],
    }),
    z.refine(({ rate, paymentPeriodicity }) => [1, paymentPeriodicity].includes(rate.periodicity), {
      error: 'Tiene que ser 1, si es una TAE, o igual que "paymentPeriodicity", si es un TIN',
      path: ["rate", "periodicity"],
    }),
  );

const planSchema = z.strictObject({
  id: text,
  name: text,
  /** Charged once if any of the accounts holds money. */
  fee: z.nullable(feeSchema),
  /** Any of them can be used. */
  accounts: z.array(accountSchema).check(z.minLength(1)),
});

const providerSchema = z.strictObject({
  kind: z.literal("provider"),
  id: text,
  name: text,
  /** At most one can be used. */
  plans: z.array(planSchema).check(z.minLength(1)),
});

export const productSchema = z.discriminatedUnion("kind", [accountSchema, providerSchema], {
  error: 'Tiene que ser un objeto con "kind": "account" o "kind": "provider"',
});

export const dataSchema = z.object({
  /** Their order decides ties. */
  products: z.array(productSchema).check(z.refine((products) => findRepeatedId(products) === undefined)),
  /** null = the user hasn't said yet. */
  total: eurosOrNone,
  taxRate: fraction,
  /** Ids of the providers, plans and accounts the user has turned off. */
  excluded: z.array(z.string()),
});

export type Fee = z.infer<typeof feeSchema>;
export type Account = z.infer<typeof accountSchema>;
export type Plan = z.infer<typeof planSchema>;
export type Provider = z.infer<typeof providerSchema>;
export type Product = z.infer<typeof productSchema>;
export type Data = z.infer<typeof dataSchema>;

export function getIds(product: Product): string[] {
  return product.kind === "account"
    ? [product.id]
    : [product.id, ...product.plans.flatMap((plan) => [plan.id, ...plan.accounts.map(({ id }) => id)])];
}

/** `excluded` refers to them, so they are unique at every level. */
export function findRepeatedId(products: Product[]): string | undefined {
  return products.flatMap(getIds).find((id, i, ids) => ids.indexOf(id) !== i);
}
