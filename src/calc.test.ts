import { describe, expect, test } from "vitest";
import { simulate, taeToTin, tinToTae, type Product } from "./calc";
import { initialProducts } from "./initialProducts";

function product(overrides: Partial<Product>): Product {
  return {
    id: "x",
    name: "X",
    active: true,
    rateType: "TAE",
    rate: 0.02,
    paymentsPerYear: 1,
    max: null,
    monthlyFee: 0,
    yearlyFee: 0,
    taxTiming: "year",
    ...overrides,
  };
}

/** Money by product id, in the order of the table. */
const amounts = (products: Product[], total: number | null, tax = 0) =>
  simulate(products, total, tax).results.map((result) => [result.product.id, result.allocated]);

describe("rates", () => {
  test("TIN to TAE compounds every payment", () => {
    expect(tinToTae(0.12, 12)).toBeCloseTo(0.12682503, 8);
    expect(tinToTae(0.035, 1)).toBeCloseTo(0.035, 12);
  });

  test("TAE to TIN is the inverse", () => {
    expect(taeToTin(0.04, 12)).toBeCloseTo(0.039284877386387, 12);
    expect(tinToTae(taeToTin(0.0202, 365), 365)).toBeCloseTo(0.0202, 12);
  });
});

describe("net rate", () => {
  const netRate = (overrides: Partial<Product>) => simulate([product(overrides)], 10_000, 0.19).results[0].netRate;

  test("yearly tax applies to the compounded interest", () => {
    expect(netRate({ rate: 0.04, paymentsPerYear: 12 })).toBeCloseTo(0.0324, 11);
  });

  test("tax per payment reduces the rate before compounding", () => {
    const net = (1 + (0.02 * 0.81) / 4) ** 4 - 1;
    expect(netRate({ rateType: "TIN", rate: 0.02, paymentsPerYear: 4, taxTiming: "payment" })).toBeCloseTo(net, 11);
  });

  test("leaves the fees out", () => {
    const { netRate, yearlyFees } = simulate([product({ rate: 0.05, monthlyFee: 5, yearlyFee: 40 })], 10_000, 0.19)
      .results[0];
    expect(netRate).toBeCloseTo(0.0405, 11);
    expect(yearlyFees).toBe(100);
  });
});

describe("simulate", () => {
  test("lists products by net rate, on or off, and funds only the ones that are on", () => {
    const products = [
      product({ id: "low", rate: 0.01 }),
      product({ id: "high", rate: 0.03, max: 2_000 }),
      product({ id: "off", rate: 0.04, active: false }),
    ];
    expect(amounts(products, 10_000)).toEqual([
      ["off", 0],
      ["high", 2_000],
      ["low", 8_000],
    ]);
  });

  test("a fee doesn't change the order, and is paid only with money in", () => {
    const { results, interest } = simulate(
      [
        product({ id: "plain", rate: 0.03, max: 9_000 }),
        product({ id: "used", rate: 0.05, max: 9_000, monthlyFee: 5 }),
        product({ id: "unused", rate: 0.04, max: 9_000, yearlyFee: 1_000 }),
      ],
      10_000,
      0,
    );
    expect(results.map((r) => [r.product.id, r.allocated])).toEqual([
      ["used", 9_000],
      ["unused", 0],
      ["plain", 1_000],
    ]);
    expect(results[0].interest).toBeCloseTo(450 - 60, 9);
    expect(results[1].interest).toBe(0);
    expect(interest).toBeCloseTo(390 + 30, 9);
  });

  test("ties keep the list's order, even if they compound differently", () => {
    const tied = [
      product({ id: "yearly", rate: 0.04 }),
      product({ id: "daily", rate: 0.04, paymentsPerYear: 365, max: 3_000 }),
      product({ id: "monthly", rate: 0.04, paymentsPerYear: 12 }),
    ];
    expect(amounts(tied, 10_000, 0.19)).toEqual([
      ["yearly", 10_000],
      ["daily", 0],
      ["monthly", 0],
    ]);
    expect(amounts(tied.toReversed(), 10_000, 0.19)).toEqual([
      ["monthly", 10_000],
      ["daily", 0],
      ["yearly", 0],
    ]);
  });

  test("without a total, lists products by net rate and allocates nothing", () => {
    const { results, ...totals } = simulate(
      [product({ id: "plain", rate: 0.03 }), product({ id: "fee", rate: 0.04, monthlyFee: 5 })],
      null,
      0,
    );
    expect(results.map((r) => r.product.id)).toEqual(["fee", "plain"]);
    expect(results.every((r) => r.allocated === 0 && r.interest === 0 && r.skipped === null)).toBe(true);
    expect(totals).toEqual({ allocated: 0, unallocated: 0, interest: 0, optimal: true });
  });

  test("handles no products", () => {
    expect(simulate([], 1_000, 0.19)).toEqual({
      results: [],
      allocated: 0,
      unallocated: 1_000,
      interest: 0,
      optimal: true,
    });
  });
});

describe("why a product gets nothing", () => {
  const skipped = (products: Product[], total: number) =>
    Object.fromEntries(simulate(products, total, 0).results.map((r) => [r.product.id, r.skipped]));

  test("its fee: says how much less there would be with it", () => {
    const products = [
      product({ id: "a", rate: 0.03, max: 10_000 }),
      product({ id: "b", rate: 0.025, max: 20_000, yearlyFee: 120 }),
      product({ id: "c", rate: 0.01 }),
    ];
    expect(skipped(products, 12_000)).toEqual({
      a: null,
      b: { reason: "fee", loss: expect.closeTo(320 - 230, 9) },
      c: null,
    });
  });

  test("its fee, with money left over", () => {
    expect(skipped([product({ rate: 0.02, yearlyFee: 5 })], 100)).toEqual({
      x: { reason: "fee", loss: expect.closeTo(3, 9) },
    });
  });

  test("no return, with money left over", () => {
    expect(skipped([product({ rate: 0 })], 100)).toEqual({ x: { reason: "no-return" } });
  });

  test("nothing to explain if it's off or its rate is no better", () => {
    const products = [
      product({ id: "off", rate: 0.05, yearlyFee: 500, active: false }),
      product({ id: "used", rate: 0.03 }),
      product({ id: "worse", rate: 0.02, yearlyFee: 5 }),
      product({ id: "zero", rate: 0 }),
    ];
    expect(skipped(products, 1_000)).toEqual({ off: null, used: null, worse: null, zero: null });
  });
});

describe("the initial list", () => {
  const funded = (total: number) =>
    simulate(initialProducts, total, 0.19)
      .results.filter((r) => r.allocated > 0)
      .map((r) => [r.product.id, r.allocated]);

  test("with 10.000 €", () => {
    const { results, interest } = simulate(initialProducts, 10_000, 0.19);
    expect(results).toHaveLength(18);
    expect(funded(10_000)).toEqual([
      ["monzo-potenciado", 5_000],
      ["b100-health", 5_000],
    ]);
    expect(interest).toBeCloseTo(5_000 * 0.0324 + 5_000 * 0.023085, 8);
  });

  test("with 50.000 €, the last 3.000 € don't pay a second MyInvestor fee", () => {
    expect(funded(50_000)).toEqual([
      ["monzo-potenciado", 5_000],
      ["myinvestor-12", 25_000],
      ["b100-health", 17_000],
      ["monzo", 3_000],
    ]);
  });
});
