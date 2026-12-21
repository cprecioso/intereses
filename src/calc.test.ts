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

const ids = (products: Product[], total = 10_000, tax = 0.19) =>
  simulate(products, total, tax).results.map((result) => result.product.id);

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

describe("net return", () => {
  const finalRate = (overrides: Partial<Product>, total = 10_000) =>
    simulate([product(overrides)], total, 0.19).results[0].finalRate;

  test("yearly tax applies to the compounded interest", () => {
    expect(finalRate({ rate: 0.04, paymentsPerYear: 12 })).toBeCloseTo(0.0324, 12);
  });

  test("tax per payment reduces the rate before compounding", () => {
    const net = (1 + (0.02 * 0.81) / 4) ** 4 - 1;
    expect(finalRate({ rateType: "TIN", rate: 0.02, paymentsPerYear: 4, taxTiming: "payment" })).toBeCloseTo(net, 12);
  });

  test("fees are spread over what the product would accept", () => {
    const fees = { rate: 0.05, monthlyFee: 5, yearlyFee: 40 };
    expect(finalRate(fees)).toBeCloseTo(0.0405 - 100 / 10_000, 12);
    expect(finalRate({ ...fees, max: 4_000 })).toBeCloseTo(0.0405 - 100 / 4_000, 12);
  });
});

describe("allocation", () => {
  test("fills products from best to worst, each up to its own maximum", () => {
    const { results, allocated, unallocated } = simulate(
      [
        product({ id: "low", rate: 0.01, max: 9_000 }),
        product({ id: "high", rate: 0.03, max: 2_000 }),
        product({ id: "mid", rate: 0.02, max: 5_000 }),
      ],
      10_000,
      0,
    );
    expect(results.map((r) => [r.product.id, r.allocated])).toEqual([
      ["high", 2_000],
      ["mid", 5_000],
      ["low", 3_000],
    ]);
    expect(allocated).toBe(10_000);
    expect(unallocated).toBe(0);
  });

  test("skips products that are off, without changing the order", () => {
    const { results } = simulate(
      [product({ id: "a", rate: 0.01 }), product({ id: "b", rate: 0.03, active: false })],
      10_000,
      0,
    );
    expect(results.map((r) => [r.product.id, r.allocated])).toEqual([
      ["b", 0],
      ["a", 10_000],
    ]);
    expect(results[0].interest).toBe(0);
  });

  test("reports the money that doesn't fit", () => {
    const { allocated, unallocated, interest } = simulate([product({ rate: 0.02, max: 4_000 })], 10_000, 0);
    expect([allocated, unallocated]).toEqual([4_000, 6_000]);
    expect(interest).toBeCloseTo(80, 9);
  });

  test("a partly filled product pays its whole fee", () => {
    const { results, interest } = simulate(
      [
        product({ id: "first", rate: 0.05, max: 9_000 }),
        product({ id: "fee", rate: 0.04, max: 8_000, monthlyFee: 5 }),
      ],
      10_000,
      0,
    );
    expect(results[1].finalRate).toBeCloseTo(0.04 - 60 / 8_000, 12);
    expect(results[1].partlyFilled).toBe(true);
    expect(results[1].interest).toBeCloseTo(1_000 * 0.04 - 60, 9);
    expect(interest).toBeCloseTo(450 - 20, 9);
  });

  test("a product without money costs nothing", () => {
    const { results } = simulate(
      [product({ id: "first", rate: 0.05 }), product({ id: "fee", rate: 0.04, monthlyFee: 5 })],
      10_000,
      0,
    );
    expect(results[1]).toMatchObject({ allocated: 0, interest: 0, partlyFilled: false });
  });

  test("floating-point leftovers don't reach the next product", () => {
    const { results, unallocated } = simulate(
      [
        product({ id: "a", rate: 0.05, max: 0.1 }),
        product({ id: "b", rate: 0.04, max: 0.2 }),
        product({ id: "fee", rate: 0.03, monthlyFee: 5 }),
      ],
      0.3,
      0,
    );
    expect(results[2]).toMatchObject({ allocated: 0, interest: 0 });
    expect(unallocated).toBe(0);
  });

  test("ties keep the list's order, even if they compound differently", () => {
    const tied = [
      product({ id: "yearly", rate: 0.04 }),
      product({ id: "daily", rate: 0.04, paymentsPerYear: 365, max: 3_000 }),
      product({ id: "monthly", rate: 0.04, paymentsPerYear: 12 }),
    ];
    expect(ids(tied)).toEqual(["yearly", "daily", "monthly"]);
    expect(ids(tied.toReversed())).toEqual(["monthly", "daily", "yearly"]);
  });

  test("without a total, ranks products as if they were full and allocates nothing", () => {
    const { results, ...totals } = simulate(
      [
        product({ id: "fee", rate: 0.04, max: 6_000, monthlyFee: 5 }),
        product({ id: "plain", rate: 0.035 }),
        product({ id: "unlimited-fee", rate: 0.02, monthlyFee: 5 }),
      ],
      null,
      0,
    );
    expect(results.map((r) => r.product.id)).toEqual(["plain", "fee", "unlimited-fee"]);
    expect(results[1].finalRate).toBeCloseTo(0.04 - 60 / 6_000, 12);
    expect(results[2].finalRate).toBeCloseTo(0.02, 12);
    expect(results.every((r) => r.allocated === 0 && r.interest === 0 && !r.partlyFilled)).toBe(true);
    expect(totals).toEqual({ allocated: 0, unallocated: 0, interest: 0 });
  });

  test("handles no money and no products", () => {
    expect(simulate([product({ monthlyFee: 5 })], 0, 0.19)).toMatchObject({ allocated: 0, interest: 0 });
    expect(simulate([], 1_000, 0.19)).toEqual({ results: [], allocated: 0, unallocated: 1_000, interest: 0 });
  });
});

test("the initial list with 10.000 €", () => {
  const { results, interest } = simulate(initialProducts, 10_000, 0.19);
  expect(results).toHaveLength(18);
  expect(results.filter((r) => r.allocated > 0).map((r) => [r.product.name, r.allocated])).toEqual([
    ["Monzo (Potenciado)", 5_000],
    ["B100 Health", 5_000],
  ]);
  expect(interest).toBeCloseTo(5_000 * 0.0324 + 5_000 * 0.023085, 8);
});
