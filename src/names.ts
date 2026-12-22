import { hasPlanChoice } from "./accounts";
import type { Account, Plan, Product } from "./schemas";

/**
 * The provider, the plan and the account, without what doesn't tell it apart: a plan that the user chooses, or an
 * account called like all the others.
 */
export function getName(product: Product, plan?: Plan, account?: Account): string {
  if (product.kind === "account" || !plan) return product.name;
  const hasChoice = hasPlanChoice(product);
  const others = (hasChoice ? [plan] : product.plans).flatMap(({ accounts }) => accounts);
  const names = [
    product.name,
    ...(hasChoice ? [] : [plan.name]),
    ...(account && others.some(({ name }) => name !== account.name) ? [account.name] : []),
  ];
  return names.reduce(join);
}

/** "MyInvestor depósitos" and "Depósito a 12 meses" make "MyInvestor Depósito a 12 meses". */
function join(start: string, end: string): string {
  const words = start.split(" ");
  const simplify = (word: string) => word.toLowerCase().replace(/s$/, "");
  const isRepeated = words.length > 1 && simplify(words[words.length - 1]) === simplify(end.split(" ")[0]);
  return [...(isRepeated ? words.slice(0, -1) : words), end].join(" ");
}
