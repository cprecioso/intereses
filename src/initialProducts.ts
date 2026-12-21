import type { Product } from "./schemas";

const defaults = {
  active: false,
  rateType: "TAE",
  paymentsPerYear: 12,
  max: 100_000,
  monthlyFee: 0,
  yearlyFee: 0,
  taxTiming: "year",
} as const;

export const initialProducts: Product[] = [
  { ...defaults, id: "monzo-potenciado", name: "Monzo (Potenciado)", active: true, rate: 0.04, max: 5_000 },
  { ...defaults, id: "b100-health-condiciones", name: "B100 Health (con condiciones)", rate: 0.034, max: 17_000 },
  { ...defaults, id: "bunq-over", name: "Bunq (Over threshold)", rateType: "TIN", rate: 0.0311, paymentsPerYear: 52 },
  {
    ...defaults,
    id: "myinvestor-12",
    name: "Myinvestor 12meses Premium",
    active: true,
    rate: 0.035,
    paymentsPerYear: 1,
    max: 25_000,
    monthlyFee: 7.99,
    taxTiming: "payment",
  },
  { ...defaults, id: "b100-health", name: "B100 Health", active: true, rate: 0.0285, max: 17_000 },
  {
    ...defaults,
    id: "myinvestor-3",
    name: "MyInvestor 3mes Premium",
    active: true,
    rate: 0.03,
    paymentsPerYear: 4,
    max: 25_000,
    monthlyFee: 7.99,
    taxTiming: "payment",
  },
  { ...defaults, id: "monzo", name: "Monzo", active: true, rate: 0.025 },
  {
    ...defaults,
    id: "myinvestor-corriente",
    name: "MyInvestor Corriente Premium",
    active: true,
    rate: 0.026,
    max: 70_000,
    monthlyFee: 7.99,
  },
  { ...defaults, id: "myinvestor-1", name: "MyInvestor 1mes", active: true, rate: 0.02, taxTiming: "payment" },
  { ...defaults, id: "rev-metal", name: "Rev Metal", rate: 0.0202, paymentsPerYear: 365, monthlyFee: 15.99 },
  // Also listed with a TAE of 3 %, which contradicts this TIN. The TIN is the one to use.
  { ...defaults, id: "b100-save", name: "B100 Save", active: true, rateType: "TIN", rate: 0.01737 },
  { ...defaults, id: "bunq-10k", name: "Bunq (<10k)", rateType: "TIN", rate: 0.0161, paymentsPerYear: 52, max: 10_000 },
  { ...defaults, id: "rev-ultra", name: "Rev Ultra", rate: 0.0227, paymentsPerYear: 365, monthlyFee: 45 },
  {
    ...defaults,
    id: "bunq-under",
    name: "Bunq (Under threshold)",
    rateType: "TIN",
    rate: 0.0151,
    paymentsPerYear: 52,
    max: 40_000,
  },
  {
    ...defaults,
    id: "indexa",
    name: "Indexa",
    active: true,
    rateType: "TIN",
    rate: 0.015,
    paymentsPerYear: 4,
    max: null,
  },
  { ...defaults, id: "rev-premium", name: "Rev Premium", rate: 0.0151, paymentsPerYear: 365, monthlyFee: 8.99 },
  { ...defaults, id: "rev-standard", name: "Rev Standard", active: true, rate: 0.0125, paymentsPerYear: 365 },
  { ...defaults, id: "rev-plus", name: "Rev Plus", rate: 0.0125, paymentsPerYear: 365, monthlyFee: 3.99 },
];

export function isInitialList(products: Product[]): boolean {
  return (
    products.length === initialProducts.length &&
    initialProducts.every((initial, index) =>
      Object.entries(initial).every(([key, value]) => products[index][key as keyof Product] === value),
    )
  );
}
