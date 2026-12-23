/** Until version 8, accounts didn't say how long they lock the money. The names of deposits do. */
export function toVersion9(state: any) {
  return {
    ...state,
    excludedTerm: null,
    products: state.products.map((product: any) =>
      product.kind === "account"
        ? addTerm(product)
        : {
            ...product,
            plans: product.plans.map((plan: any) => ({
              ...plan,
              accounts: plan.accounts.map((account: any) => addTerm(account, plan.name, product.name)),
            })),
          },
    ),
  };
}

function addTerm(account: any, ...parentNames: string[]) {
  const names = [account.name, ...parentNames].join(" ");
  // The first lists had names like "MyInvestor 3mes Premium".
  const isDeposit = /dep[oó]sito|^myinvestor \d/i.test(names);
  const months = Number(/(\d+) ?mes/i.exec(names)?.[1]);
  return { ...account, termMonths: isDeposit && months >= 1 && months <= 600 ? months : null };
}
