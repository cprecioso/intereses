import { allocate, roundToCents } from "./allocate";

export interface Product {
  id: string;
  name: string;
  active: boolean;
  /** Which of the two rates the user typed. The other one is computed. */
  rateType: "TAE" | "TIN";
  /** Fraction: 0.04 is 4 %. */
  rate: number;
  paymentsPerYear: number;
  /** Most money the product accepts, in euros. null = no limit. */
  max: number | null;
  monthlyFee: number;
  yearlyFee: number;
  /** Tax withheld at every payment (before compounding) or once a year. */
  taxTiming: "payment" | "year";
}

export interface Result {
  product: Product;
  tae: number;
  tin: number;
  /** Yearly return after tax and before fees. Sort key. */
  netRate: number;
  yearlyFees: number;
  allocated: number;
  /** Yearly interest on `allocated`, after tax and the whole fee. */
  interest: number;
  /**
   * Why an active product gets no money, when its rate suggests it should. `loss` is
   * how much less all the products would yield together if this one were used.
   */
  skipped: { reason: "fee"; loss: number } | { reason: "no-return" } | null;
}

export interface Simulation {
  /** By net rate, highest first. */
  results: Result[];
  allocated: number;
  unallocated: number;
  interest: number;
  /** False if a better allocation may exist. */
  optimal: boolean;
}

export function tinToTae(tin: number, paymentsPerYear: number): number {
  return (1 + tin / paymentsPerYear) ** paymentsPerYear - 1;
}

export function taeToTin(tae: number, paymentsPerYear: number): number {
  return paymentsPerYear * ((1 + tae) ** (1 / paymentsPerYear) - 1);
}

export function bothRates(product: Pick<Product, "rateType" | "rate" | "paymentsPerYear">): {
  tae: number;
  tin: number;
} {
  const { rateType, rate, paymentsPerYear } = product;
  return rateType === "TAE"
    ? { tae: rate, tin: taeToTin(rate, paymentsPerYear) }
    : { tae: tinToTae(rate, paymentsPerYear), tin: rate };
}

/** Without a total (null), nothing is allocated. */
export function simulate(products: Product[], total: number | null, taxRate: number): Simulation {
  const money = total ?? 0;
  const options = products.map((product) => ({
    rate: netRate(product, taxRate),
    capacity: product.active ? (product.max ?? Infinity) : 0,
    fee: product.monthlyFee * 12 + product.yearlyFee,
  }));
  const { amounts, interest, optimal } = allocate(options, money);
  const allocated = roundToCents(amounts.reduce((sum, amount) => sum + amount, 0));
  const unallocated = roundToCents(money - allocated);
  const lowestUsedRate = Math.min(...options.filter((_, i) => amounts[i] > 0).map((option) => option.rate));

  function whySkipped(i: number): Result["skipped"] {
    const { rate, fee } = options[i];
    if (money === 0 || !optimal || !products[i].active || amounts[i] > 0) return null;
    if (rate <= 0) return unallocated > 0 ? { reason: "no-return" } : null;
    if (fee === 0 || (unallocated === 0 && rate <= lowestUsedRate)) return null;
    const withFeePaid = allocate(options.with(i, { ...options[i], fee: 0 }), money);
    return { reason: "fee", loss: Math.max(0, interest - (withFeePaid.interest - fee)) };
  }

  const results = products.map((product, i): Result => {
    const { rate, fee } = options[i];
    return {
      product,
      ...bothRates(product),
      netRate: rate,
      yearlyFees: fee,
      allocated: amounts[i],
      interest: amounts[i] > 0 ? amounts[i] * rate - fee : 0,
      skipped: whySkipped(i),
    };
  });
  // The sort is stable, so ties keep the list's order.
  results.sort((a, b) => b.netRate - a.netRate);

  return { results, allocated, unallocated, interest, optimal };
}

/** Yearly return after tax and before fees. */
function netRate(product: Product, taxRate: number): number {
  const { tin } = bothRates(product);
  const rate =
    product.taxTiming === "payment"
      ? tinToTae(tin * (1 - taxRate), product.paymentsPerYear)
      : tinToTae(tin, product.paymentsPerYear) * (1 - taxRate);
  // Drops floating-point noise, so that equal returns count as a tie.
  return Math.round(rate * 1e12) / 1e12;
}
