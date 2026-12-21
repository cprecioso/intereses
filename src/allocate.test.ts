import { describe, expect, test } from "vitest";
import { allocate, type Option } from "./allocate";

const option = (rate: number, capacity = Infinity, fee = 0): Option => ({ rate, capacity, fee });

describe("allocate", () => {
  test("doesn't pay a fee that costs more than it brings (issue 2)", () => {
    const options = [option(0.03, 10_000), option(0.025, 20_000, 120), option(0.01)];
    const { amounts, interest } = allocate(options, 12_000);
    expect(amounts).toEqual([10_000, 0, 2_000]);
    expect(interest).toBeCloseTo(320, 9);
    // With enough money, the fee pays off.
    expect(allocate(options, 30_000).amounts).toEqual([10_000, 20_000, 0]);
  });

  test("can leave a better rate out, to fill a product that has already paid its fee", () => {
    const { amounts, interest } = allocate([option(0.04, 5_000, 90), option(0.035, 10_000, 90)], 10_000);
    expect(amounts).toEqual([0, 10_000]);
    expect(interest).toBeCloseTo(260, 9);
  });

  test("no limits: everything goes to the best option for that total", () => {
    const options = [option(0.02), option(0.03, Infinity, 100)];
    expect(allocate(options, 9_000).amounts).toEqual([9_000, 0]);
    expect(allocate(options, 11_000).amounts).toEqual([0, 11_000]);
  });

  test("leaves out the money that doesn't fit, or that no option improves the result with", () => {
    expect(allocate([option(0.02, 4_000)], 10_000).amounts).toEqual([4_000]);
    expect(allocate([option(0.02, 4_000), option(0.02, 6_000, 120)], 10_000).amounts).toEqual([4_000, 0]);
    // Breaking even is no improvement.
    expect(allocate([option(0.02, 6_000, 120)], 6_000).amounts).toEqual([0]);
  });

  test("puts nothing in zero or negative returns", () => {
    const { amounts, interest } = allocate([option(0), option(-0.01), option(0, 500, 10)], 1_000);
    expect(amounts).toEqual([0, 0, 0]);
    expect(interest).toBe(0);
  });

  test("nothing to allocate, or nothing to allocate it to", () => {
    expect(allocate([option(0.02), option(0.03, 100, 5)], 0)).toEqual({ amounts: [0, 0], interest: 0, optimal: true });
    expect(allocate([], 100)).toEqual({ amounts: [], interest: 0, optimal: true });
  });

  test("a very small total never pays a fee", () => {
    expect(allocate([option(0.04, 5_000, 0.01), option(0.01)], 0.01).amounts).toEqual([0, 0.01]);
  });

  test("a very large total", () => {
    const options = [option(0.03, 25_000, 95.88), option(0.025, 100_000), option(0.02, 10, 0.05), option(0.01)];
    expect(allocate(options, 1_000_000_000).amounts).toEqual([25_000, 100_000, 10, 999_874_990]);
  });

  test("floating-point leftovers don't reach the next option", () => {
    expect(allocate([option(0.05, 0.1), option(0.04, 0.2), option(0.03)], 0.3).amounts).toEqual([0.1, 0.2, 0]);
  });
});

describe("ties follow the list's order", () => {
  test("same rate", () => {
    expect(allocate([option(0.02, 3_000), option(0.02, 5_000), option(0.02)], 7_000).amounts).toEqual([
      3_000, 4_000, 0,
    ]);
  });

  test("same rate and fee", () => {
    const same = option(0.03, 5_000, 20);
    expect(allocate([same, same, same], 5_000).amounts).toEqual([5_000, 0, 0]);
    expect(allocate([same, same, same], 9_000).amounts).toEqual([5_000, 4_000, 0]);
  });

  test("a fee that a higher rate makes up for exactly", () => {
    const plain = option(0.02);
    const withFee = option(0.03, Infinity, 100);
    expect(allocate([plain, withFee], 10_000).amounts).toEqual([10_000, 0]);
    expect(allocate([withFee, plain], 10_000).amounts).toEqual([10_000, 0]);
  });
});

/** The best of every combination of fees, each filled by rate. */
function bruteForce(options: Option[], total: number): number {
  let best = 0;
  for (let used = 0; used < 2 ** options.length; used++) {
    let left = total;
    let interest = 0;
    for (const { rate, capacity, fee } of options.filter((_, i) => used & (1 << i)).sort((a, b) => b.rate - a.rate)) {
      const amount = Math.min(left, capacity);
      left -= amount;
      interest += amount * rate - fee;
    }
    best = Math.max(best, interest);
  }
  return best;
}

/** Repeatable random numbers from 0 to 1 (mulberry32). */
function randomFrom(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

test("matches brute force on random cases", () => {
  const random = randomFrom(1);
  const cents = (euros: number) => Math.round(euros * 100) / 100;
  for (let run = 0; run < 5_000; run++) {
    const total = cents(10 ** (random() * 8 - 2) + 0.01);
    // Coarse rates and fees, so that there are ties too.
    const options = Array.from({ length: 1 + Math.floor(random() * 8) }, () =>
      option(
        Math.round(random() * 50 - 5) / 1_000,
        random() < 0.2 ? Infinity : cents(random() * total + 0.01),
        random() < 0.4 ? 0 : cents(random() * total * 0.02),
      ),
    );
    const { amounts, interest, optimal } = allocate(options, total);
    const context = JSON.stringify({ run, total, options, amounts });

    expect(optimal, context).toBe(true);
    expect(Math.abs(interest - bruteForce(options, total)), context).toBeLessThan(1e-5);
    expect(
      amounts.reduce((sum, amount) => sum + amount, 0),
      context,
    ).toBeLessThan(total + 0.001);
    amounts.forEach((amount, i) => {
      expect(amount, context).toBeGreaterThanOrEqual(0);
      expect(amount, context).toBeLessThanOrEqual(options[i].capacity);
      // No product loses money by itself.
      if (amount > 0) expect(amount * options[i].rate - options[i].fee, context).toBeGreaterThan(0);
    });
  }
});
