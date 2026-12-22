import * as z from "zod/mini";

// The descriptions go in the JSON Schema of the editor and of the prompt for an AI. They include the rules that it can't express.

const text = z.string().check(z.minLength(1));
const id = text.check(
  z.describe(
    "Distinto de todos los demás, también de los de otros productos. Los datos guardados lo usan: no lo cambies sin motivo",
  ),
);
const euros = z.number().check(z.gt(0), z.describe("En euros"));
const eurosOrNone = z.nullable(euros);
const fraction = z.number().check(z.gte(0), z.lte(1), z.describe("En tanto por uno: 0.025 es un 2,5 %"));
const periodicity = z
  .int()
  .check(z.gte(1), z.lte(365), z.describe("Veces al año: 1 anual, 12 mensual, 52 semanal, 365 diaria"));

const referenceSchema = z
  .strictObject({ parameter: text })
  .check(
    z.describe(
      'La cantidad que el usuario escribe en la tabla. "parameter" es el "id" de uno de los "parameters" de este producto, con "kind": "amount"',
    ),
  );
const referenceError = { error: 'Tiene que ser un número o una referencia, como { "parameter": "id" }' };
const amount = z.union([euros, referenceSchema], referenceError);
const amountOrNone = z.nullable(amount);

const amountParameterSchema = z.strictObject({
  kind: z.literal("amount", { error: 'Tiene que ser "amount". Los de tipo "plan" son solo para proveedores' }),
  id,
  name: text,
});

const providerParameterSchema = z.strictObject({
  /** The value of a "plan" one is the id of the plan that the user chooses. */
  kind: z
    .enum(["amount", "plan"])
    .check(
      z.describe('"amount": una cantidad. "plan": qué plan se usa, que así lo elige el usuario y no la aplicación'),
    ),
  id,
  name: text,
});

const bracketSchema = z
  .strictObject({
    from: z.union([z.number().check(z.gte(0), z.describe("En euros")), referenceSchema], referenceError),
    interest: fraction,
  })
  .check(z.describe('El interés se aplica solo al dinero desde "from" hasta el siguiente tramo, como en un impuesto'));

const bracketOrder = 'El primer tramo tiene que empezar en 0 y cada "from" ser mayor que el anterior';
const bracketsSchema = z.array(bracketSchema).check(
  z.minLength(1),
  z.refine((all) => all.every(({ from }, i) => (i === 0 ? from === 0 : all.slice(0, i).every(isBefore(from)))), {
    error: bracketOrder,
  }),
  z.describe(bracketOrder),
);

const ratePeriodicity = 'Tiene que ser 1, si es una TAE, o igual que "paymentPeriodicity", si es un TIN';
const rateSchema = z.strictObject({
  interest: z.union([fraction, bracketsSchema], {
    error: 'Tiene que ser un número entre 0 y 1, o una lista de tramos con "from" e "interest"',
  }),
  periodicity: periodicity.check(z.describe(ratePeriodicity)),
});

const feeSchema = z
  .strictObject({ amount: euros, periodicity })
  .check(z.describe('"amount" se paga "periodicity" veces al año'));

const planAccountSchema = z
  .strictObject({
    kind: z.literal("account"),
    id,
    name: text,
    rate: rateSchema,
    paymentPeriodicity: periodicity.check(z.describe("Cuántas veces al año se pagan los intereses: 12 es cada mes")),
    taxTiming: z
      .enum(["payment", "year"])
      .check(
        z.describe(
          'Cuándo se pagan los impuestos. "payment": en cada pago de intereses, antes de capitalizar. "year": una vez al año',
        ),
      ),
    min: amountOrNone.check(
      z.describe('La cuenta no se usa con menos dinero. No puede ser mayor que "max". null = sin mínimo'),
    ),
    max: amountOrNone.check(z.describe("null = sin límite")),
    fee: z.nullable(feeSchema),
  })
  .check(
    z.refine(({ min, max }) => typeof min !== "number" || typeof max !== "number" || min <= max, {
      error: "No puede ser mayor que el máximo",
      path: ["min"],
    }),
    z.refine(({ rate, paymentPeriodicity }) => [1, paymentPeriodicity].includes(rate.periodicity), {
      error: ratePeriodicity,
      path: ["rate", "periodicity"],
    }),
  );

const accountSchema = z.safeExtend(planAccountSchema, { parameters: z.optional(z.array(amountParameterSchema)) });

export const planSchema = z.strictObject({
  id,
  name: text,
  fee: z.nullable(feeSchema).check(z.describe("Se paga una sola vez si alguna de las cuentas tiene dinero")),
  accounts: z.array(planAccountSchema).check(z.minLength(1), z.describe("Se pueden usar varias a la vez")),
});

const onePlanParameter = 'Solo puede haber uno de tipo "plan"';
const providerSchema = z.strictObject({
  kind: z.literal("provider"),
  id,
  name: text,
  parameters: z.optional(
    z.array(providerParameterSchema).check(
      z.refine((all) => all.filter(({ kind }) => kind === "plan").length <= 1, {
        error: onePlanParameter,
      }),
      z.describe(onePlanParameter),
    ),
  ),
  plans: z.array(planSchema).check(z.minLength(1), z.describe("Se usa uno como mucho")),
});

const uncheckedProductSchema = z.discriminatedUnion("kind", [accountSchema, providerSchema], {
  error: 'Tiene que ser un objeto con "kind": "account" o "kind": "provider"',
});

export const productSchema = uncheckedProductSchema.check(
  z.superRefine((product, { addIssue }) =>
    findParameterErrors(product).forEach(({ id, message }) =>
      addIssue({ code: "custom", message, params: { id }, input: product }),
    ),
  ),
  z.describe(
    'Una cuenta o depósito, o un proveedor con planes. Todos los "parameters" con "kind": "amount" tienen que usarse en alguna cantidad, con { "parameter": "id" }',
  ),
);

export const dataSchema = z.object({
  /** Their order decides ties. */
  products: z.array(productSchema).check(z.refine((products) => findRepeatedId(products) === undefined)),
  /** null = the user hasn't said yet. */
  total: eurosOrNone,
  /** Ids of the providers, plans and accounts the user has turned off. */
  excluded: z.array(z.string()),
  /** What the user gives to each parameter, by its id. null = nothing yet. */
  parameters: z.record(z.string(), z.nullable(z.union([euros, text]))),
  /** The initial list that the products come from, or a later one that the user preferred not to restore. */
  initialListId: z.number(),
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

/** Wherever the account is. Without `planFee`, its plan keeps the one it has. */
export function replaceAccount(product: Product, account: Account, planFee?: Fee | null): Product {
  const replaced = mapAccounts(product, (old) => (old.id === account.id ? account : old));
  if (replaced.kind === "account" || planFee === undefined) return replaced;
  const plans = replaced.plans.map((plan) => (plan.accounts.includes(account) ? { ...plan, fee: planFee } : plan));
  return { ...replaced, plans };
}

/** The ids of the parameters it uses. */
export function getReferences({ rate, min, max }: Account): string[] {
  const starts = typeof rate.interest === "number" ? [] : rate.interest.map(({ from }) => from);
  return [min, max, ...starts].flatMap((amount) => (typeof amount === "object" && amount ? [amount.parameter] : []));
}

function findParameterErrors(product: Product): { id: string; message: string }[] {
  const parameters = product.parameters ?? [];
  const repeated = parameters.find(({ id }, i) => parameters.findIndex((other) => other.id === id) !== i);
  if (repeated) return [{ id: repeated.id, message: `El id "${repeated.id}" está repetido en "parameters"` }];

  const used = [...new Set(getAccounts(product).flatMap(({ account }) => getReferences(account)))];
  const amounts = parameters.filter(({ kind }) => kind === "amount").map(({ id }) => id);
  return [
    ...used
      .filter((id) => !amounts.includes(id))
      .map((id) => ({ id, message: `Se usa el parámetro "${id}", pero no está en "parameters" con "kind": "amount"` })),
    ...amounts
      .filter((id) => !used.includes(id))
      .map((id) => ({
        id,
        message: `El parámetro "${id}" no se usa: ponlo en alguna cantidad o quítalo de "parameters"`,
      })),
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
