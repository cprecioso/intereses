import { expect, test } from "vitest";
import {
  formatEuros,
  formatNumber,
  formatPercent,
  parseEuros,
  parseNumber,
  parseOptionalEuros,
  parsePercent,
  parsePositiveEuros,
} from "./numbers";

test.each([
  ["10000", 10_000],
  ["10.000", 10_000],
  ["1.234.567,89", 1_234_567.89],
  ["10 000", 10_000],
  ["3,93", 3.93],
  [" 3,93 % ", 3.93],
  ["5.000 €", 5_000],
  [",5", 0.5],
  ["5,", 5],
  ["0", 0],
])("reads %j", (text, value) => expect(parseNumber(text)).toBe(value));

test.each(["", ",", "abc", "-5", "3.5", "1.23", "0.123", "1,234.56", "1,2,3", "1e5", "10.0000"])("rejects %j", (text) =>
  expect(parseNumber(text)).toBeNull(),
);

test("limits what each kind of field accepts", () => {
  expect(parseEuros("7,999")).toEqual({ value: 8 });
  expect(parseEuros("9.999.999.999").error).toBeDefined();
  expect(parsePositiveEuros("0").error).toBeDefined();
  expect(parseOptionalEuros(" ")).toEqual({ value: null });
  expect(parseOptionalEuros("5.000")).toEqual({ value: 5_000 });
  expect(parseOptionalEuros("0").error).toBeDefined();
  expect(parsePercent("19")).toEqual({ value: 0.19 });
  expect(parsePercent("101").error).toBeDefined();
});

test("formats as in Spain", () => {
  expect(formatEuros(1234.5)).toBe("1.234,50\u00a0€");
  expect(formatEuros(-0.001)).toBe("0,00\u00a0€");
  expect(formatPercent(0.0324)).toBe("3,24\u00a0%");
  expect(formatNumber(0.0311 * 100)).toBe("3,11");
  expect(formatNumber(5000)).toBe("5.000");
});
