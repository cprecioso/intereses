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
  yearlyFees: number;
  /** Net yearly return after tax and fees if the product were filled. Sort key. */
  finalRate: number;
  allocated: number;
  /** Net yearly interest on `allocated`, after the whole fixed fee. */
  interest: number;
  /** The product has money, but less than the deposit `finalRate` assumes. */
  partlyFilled: boolean;
}

export interface Simulation {
  /** Best to worst. */
  results: Result[];
  allocated: number;
  unallocated: number;
  interest: number;
}

export function tinToTae(tin: number, paymentsPerYear: number): number {
  return (1 + tin / paymentsPerYear) ** paymentsPerYear - 1;
}

export function taeToTin(tae: number, paymentsPerYear: number): number {
  return paymentsPerYear * ((1 + tae) ** (1 / paymentsPerYear) - 1);
}

export function bothRates(
  product: Pick<Product, "rateType" | "rate" | "paymentsPerYear">,
): { tae: number; tin: number } {
  const { rateType, rate, paymentsPerYear } = product;
  return rateType === "TAE"
    ? { tae: rate, tin: taeToTin(rate, paymentsPerYear) }
    : { tae: tinToTae(rate, paymentsPerYear), tin: rate };
}

/**
 * Without a total (null), nothing is allocated and the ranking assumes enough
 * money to fill every product up to its maximum.
 */
export function simulate(products: Product[], total: number | null, taxRate: number): Simulation {
  const evaluated = products.map((product) => {
    const { tae, tin } = bothRates(product);
    const rateAfterTax =
      product.taxTiming === "payment"
        ? tinToTae(tin * (1 - taxRate), product.paymentsPerYear)
        : tinToTae(tin, product.paymentsPerYear) * (1 - taxRate);
    const yearlyFees = product.monthlyFee * 12 + product.yearlyFee;
    // The ranking assumes as much of the total as the product accepts.
    const deposit = Math.min(total ?? Infinity, product.max ?? Infinity);
    const finalRate = deposit > 0 ? rateAfterTax - yearlyFees / deposit : 0;
    return { product, tae, tin, rateAfterTax, yearlyFees, deposit, finalRate };
  });

  // The sort is stable, so ties keep the list's order.
  evaluated.sort((a, b) => sortKey(b.finalRate) - sortKey(a.finalRate));

  let unallocated = total ?? 0;
  const results = evaluated.map(({ rateAfterTax, deposit, ...rest }): Result => {
    const { active, max } = rest.product;
    const allocated = active ? Math.min(unallocated, max ?? Infinity) : 0;
    unallocated = roundToCents(unallocated - allocated);
    return {
      ...rest,
      allocated,
      interest: allocated > 0 ? allocated * rateAfterTax - rest.yearlyFees : 0,
      partlyFilled: allocated > 0 && allocated < deposit,
    };
  });

  return {
    results,
    allocated: roundToCents((total ?? 0) - unallocated),
    unallocated,
    interest: results.reduce((sum, result) => sum + result.interest, 0),
  };
}

/** Drops floating-point noise, so that equal returns count as a tie. */
function sortKey(rate: number): number {
  return Math.round(rate * 1e10);
}

/** Without this, a leftover like 1e-14 € would "fund" a product and charge its fee. */
function roundToCents(euros: number): number {
  return Math.round(euros * 100) / 100;
}
