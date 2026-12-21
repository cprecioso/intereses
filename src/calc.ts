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

/** What a product gets. */
export interface Share {
  allocated: number;
  /** Yearly interest on `allocated`, after tax and the whole fee. */
  interest: number;
  /**
   * Why an active product gets no money, when its rate suggests it should. `loss` is
   * how much less all the products would yield together if this one were used.
   */
  skipped: { reason: "fee"; loss: number } | { reason: "no-return" } | null;
}

export interface Split {
  /** The money to split. null = the user hasn't said yet. */
  total: number | null;
  /** By product id. */
  shares: Record<string, Share>;
  allocated: number;
  unallocated: number;
  interest: number;
  /** False if a better split may exist. */
  optimal: boolean;
}

export interface Result extends Share {
  product: Product;
  tae: number;
  tin: number;
  /** Yearly return after tax and before fees. Sort key. */
  netRate: number;
  yearlyFees: number;
}

export interface Simulation extends Omit<Split, "shares"> {
  /** By net rate, highest first. */
  results: Result[];
}

function tinToTae(tin: number, paymentsPerYear: number): number {
  return (1 + tin / paymentsPerYear) ** paymentsPerYear - 1;
}

function taeToTin(tae: number, paymentsPerYear: number): number {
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

export const emptySplit: Split = {
  total: null,
  shares: {},
  allocated: 0,
  unallocated: 0,
  interest: 0,
  optimal: true,
};

/** Can take long with many similar fees, so it runs in a worker. */
export function splitMoney(products: Product[], total: number | null, taxRate: number): Split {
  if (total === null) return emptySplit;
  const options = products.map((product) => ({
    rate: getNetRate(product, taxRate),
    capacity: product.active ? (product.max ?? Infinity) : 0,
    fee: getYearlyFees(product),
  }));
  const { amounts, interest, optimal } = allocate(options, total);
  const allocated = roundToCents(amounts.reduce((sum, amount) => sum + amount, 0));
  const unallocated = roundToCents(total - allocated);
  const lowestUsedRate = Math.min(...options.filter((_, i) => amounts[i] > 0).map((option) => option.rate));

  function whySkipped(i: number, total: number): Share["skipped"] {
    const { rate, fee } = options[i];
    if (!optimal || !products[i].active || amounts[i] > 0) return null;
    if (rate <= 0) return unallocated > 0 ? { reason: "no-return" } : null;
    if (fee === 0 || (unallocated === 0 && rate <= lowestUsedRate)) return null;
    const withFeePaid = allocate(options.with(i, { ...options[i], fee: 0 }), total);
    return { reason: "fee", loss: Math.max(0, interest - (withFeePaid.interest - fee)) };
  }

  const shares = products.map(({ id }, i): [string, Share] => [
    id,
    {
      allocated: amounts[i],
      interest: amounts[i] > 0 ? amounts[i] * options[i].rate - options[i].fee : 0,
      skipped: whySkipped(i, total),
    },
  ]);
  return { total, shares: Object.fromEntries(shares), allocated, unallocated, interest, optimal };
}

/** Puts a split, which can be from before the last change, next to the current products. */
export function simulate(products: Product[], taxRate: number, { shares, ...split }: Split): Simulation {
  const results = products.map((product): Result => ({
    product,
    ...bothRates(product),
    netRate: getNetRate(product, taxRate),
    yearlyFees: getYearlyFees(product),
    ...(shares[product.id] ?? { allocated: 0, interest: 0, skipped: null }),
  }));
  // The sort is stable, so ties keep the list's order.
  results.sort((a, b) => b.netRate - a.netRate);
  return { ...split, results };
}

function getYearlyFees({ monthlyFee, yearlyFee }: Product): number {
  return monthlyFee * 12 + yearlyFee;
}

/** Yearly return after tax and before fees. */
function getNetRate(product: Product, taxRate: number): number {
  const { tin } = bothRates(product);
  const rate =
    product.taxTiming === "payment"
      ? tinToTae(tin * (1 - taxRate), product.paymentsPerYear)
      : tinToTae(tin, product.paymentsPerYear) * (1 - taxRate);
  // Drops floating-point noise, so that equal returns count as a tie.
  return Math.round(rate * 1e12) / 1e12;
}
