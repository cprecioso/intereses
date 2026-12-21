import { expect, test } from "vitest";
import { initialProducts } from "./initialProducts";
import { emptyForm, parseForm, toForm } from "./productForm";

test("editing without changes keeps every product as it was", () => {
  for (const product of initialProducts) {
    const { id: _id, active: _active, rate, ...rest } = product;
    const parsed = parseForm(toForm(product));
    expect(parsed).toMatchObject({ values: rest });
    expect("values" in parsed && parsed.values.rate).toBeCloseTo(rate, 14);
  }
});

test("blank maximum means no limit and blank fees mean none", () => {
  expect(parseForm({ ...emptyForm, name: " Mi cuenta ", rate: "2,5" })).toEqual({
    values: {
      name: "Mi cuenta",
      rateType: "TAE",
      rate: 0.025,
      paymentsPerYear: 12,
      max: null,
      monthlyFee: 0,
      yearlyFee: 0,
      taxTiming: "year",
    },
  });
});

test("reports every invalid field", () => {
  const parsed = parseForm({
    ...emptyForm,
    name: " ",
    rate: "3.5",
    paymentsPerYear: "0",
    max: "0",
    monthlyFee: "-1",
    yearlyFee: "x",
  });
  expect("errors" in parsed && Object.keys(parsed.errors)).toEqual([
    "name",
    "rate",
    "paymentsPerYear",
    "max",
    "monthlyFee",
    "yearlyFee",
  ]);
  expect("errors" in parsed && Object.values(parsed.errors).every(Boolean)).toBe(true);
});
