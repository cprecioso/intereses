// Apart from the schemas, so that the worker doesn't load zod.
import type { Account, Plan, Product, Provider } from "./schemas";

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
