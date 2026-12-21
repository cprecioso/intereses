import * as z from "zod/mini";

const text = z.string().check(z.minLength(1));
const euros = z.number().check(z.gt(0));
const eurosOrNone = z.nullable(euros);
/** Fraction: 0.04 is 4 %. */
const fraction = z.number().check(z.gte(0), z.lte(1));
/** Times per year: 1 yearly, 12 monthly, 52 weekly, 365 daily. */
const periodicity = z.int().check(z.gte(1), z.lte(365));

/** Uses the value the user gives to an amount parameter of the same product. */
const referenceSchema = z.strictObject({ parameter: text });
const referenceError = { error: 'Tiene que ser un número o una referencia, como { "parameter": "id" }' };
const amount = z.union([euros, referenceSchema], referenceError);
const amountOrNone = z.nullable(amount);

const amountParameterSchema = z.strictObject({
  kind: z.literal("amount", { error: 'Tiene que ser "amount". Los de tipo "plan" son solo para proveedores' }),
  id: text,
  name: text,
});

const providerParameterSchema = z.strictObject({
  /** The value of a "plan" one is the id of the plan that the user chooses. */
  kind: z.enum(["amount", "plan"]),
  id: text,
  name: text,
});

/** Marginal, like tax brackets: applies to the money from here to the next one. */
const bracketSchema = z.strictObject({
  from: z.union([z.number().check(z.gte(0)), referenceSchema], referenceError),
  interest: fraction,
});

const bracketsSchema = z.array(bracketSchema).check(
  z.minLength(1),
  z.refine((all) => all.every(({ from }, i) => (i === 0 ? from === 0 : all.slice(0, i).every(isBefore(from)))), {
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

const planAccountSchema = z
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
    min: amountOrNone,
    /** null = no limit. */
    max: amountOrNone,
    fee: z.nullable(feeSchema),
  })
  .check(
    z.refine(({ min, max }) => typeof min !== "number" || typeof max !== "number" || min <= max, {
      error: "No puede ser mayor que el máximo",
      path: ["min"],
    }),
    z.refine(({ rate, paymentPeriodicity }) => [1, paymentPeriodicity].includes(rate.periodicity), {
      error: 'Tiene que ser 1, si es una TAE, o igual que "paymentPeriodicity", si es un TIN',
      path: ["rate", "periodicity"],
    }),
  );

const accountSchema = z.safeExtend(planAccountSchema, { parameters: z.optional(z.array(amountParameterSchema)) });

const planSchema = z.strictObject({
  id: text,
  name: text,
  /** Charged once if any of the accounts holds money. */
  fee: z.nullable(feeSchema),
  /** Any of them can be used. */
  accounts: z.array(planAccountSchema).check(z.minLength(1)),
});

const providerSchema = z.strictObject({
  kind: z.literal("provider"),
  id: text,
  name: text,
  parameters: z.optional(
    z.array(providerParameterSchema).check(
      z.refine((all) => all.filter(({ kind }) => kind === "plan").length <= 1, {
        error: 'Solo puede haber uno de tipo "plan"',
      }),
    ),
  ),
  /** At most one can be used. */
  plans: z.array(planSchema).check(z.minLength(1)),
});

const uncheckedProductSchema = z.discriminatedUnion("kind", [accountSchema, providerSchema], {
  error: 'Tiene que ser un objeto con "kind": "account" o "kind": "provider"',
});

export const productSchema = uncheckedProductSchema.check(
  z.superRefine((product, { addIssue }) => findParameterErrors(product).forEach((error) => addIssue(error))),
);

export const dataSchema = z.object({
  /** Their order decides ties. */
  products: z.array(productSchema).check(z.refine((products) => findRepeatedId(products) === undefined)),
  /** null = the user hasn't said yet. */
  total: eurosOrNone,
  taxRate: fraction,
  /** Ids of the providers, plans and accounts the user has turned off. */
  excluded: z.array(z.string()),
  /** What the user gives to each parameter, by its id. null = nothing yet. */
  parameters: z.record(z.string(), z.nullable(z.union([euros, text]))),
});

export type Fee = z.infer<typeof feeSchema>;
export type Account = z.infer<typeof accountSchema>;
export type Amount = z.infer<typeof amount>;
export type Parameter = z.infer<typeof providerParameterSchema>;
export type Plan = z.infer<typeof planSchema>;
export type Provider = z.infer<typeof providerSchema>;
export type Product = z.infer<typeof uncheckedProductSchema>;
export type Data = z.infer<typeof dataSchema>;

interface ProductAccount {
  account: Account;
  /** Where it is, if it isn't a product by itself. */
  parent?: { provider: Provider; plan: Plan };
}

/** True if the user chooses the plan, and not the app. */
export const hasPlanChoice = (product: Product) => product.parameters?.some(({ kind }) => kind === "plan") ?? false;

export function getAccounts(product: Product): ProductAccount[] {
  return product.kind === "account"
    ? [{ account: product }]
    : product.plans.flatMap((plan) =>
        plan.accounts.map((account) => ({ account, parent: { provider: product, plan } })),
      );
}

export function mapAccounts(product: Product, update: (account: Account) => Account): Product {
  return product.kind === "account"
    ? update(product)
    : { ...product, plans: product.plans.map((plan) => ({ ...plan, accounts: plan.accounts.map(update) })) };
}

/** The ids of the parameters it uses. */
export function getReferences({ rate, min, max }: Account): string[] {
  const starts = typeof rate.interest === "number" ? [] : rate.interest.map(({ from }) => from);
  return [min, max, ...starts].flatMap((amount) => (typeof amount === "object" && amount ? [amount.parameter] : []));
}

function findParameterErrors(product: Product): string[] {
  const parameters = product.parameters ?? [];
  const repeated = parameters.find(({ id }, i) => parameters.findIndex((other) => other.id === id) !== i);
  if (repeated) return [`El id "${repeated.id}" está repetido en "parameters"`];

  const used = [...new Set(getAccounts(product).flatMap(({ account }) => getReferences(account)))];
  const amounts = parameters.filter(({ kind }) => kind === "amount").map(({ id }) => id);
  return [
    ...used
      .filter((id) => !amounts.includes(id))
      .map((id) => `Se usa el parámetro "${id}", pero no está en "parameters" con "kind": "amount"`),
    ...amounts
      .filter((id) => !used.includes(id))
      .map((id) => `El parámetro "${id}" no se usa: ponlo en alguna cantidad o quítalo de "parameters"`),
  ];
}

/** With references, it's only known that the same one can't be twice. */
function isBefore(from: Amount) {
  return (before: { from: Amount }) =>
    typeof from === "number" && typeof before.from === "number"
      ? before.from < from
      : JSON.stringify(before.from) !== JSON.stringify(from);
}

export function getIds(product: Product): string[] {
  const parameters = (product.parameters ?? []).map(({ id }) => id);
  return product.kind === "account"
    ? [product.id, ...parameters]
    : [product.id, ...parameters, ...product.plans.flatMap((plan) => [plan.id, ...plan.accounts.map(({ id }) => id)])];
}

/** The saved data refers to them, so they are unique at every level. */
export function findRepeatedId(products: Product[]): string | undefined {
  return products.flatMap(getIds).find((id, i, ids) => ids.indexOf(id) !== i);
}
