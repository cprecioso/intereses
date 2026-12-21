import { roundToCents } from "./allocate";

/** Until version 4, each product was a single account, with the two fees and one of the rates. */
export function toVersion5(state: any) {
  return {
    ...state,
    products: state.products.map((old: any) => ({
      kind: "account",
      id: old.id,
      name: old.name,
      rate: { interest: old.rate, periodicity: { TAE: 1, TIN: old.paymentsPerYear }[old.rateType as string] },
      paymentPeriodicity: old.paymentsPerYear,
      taxTiming: old.taxTiming,
      min: null,
      max: old.max,
      fee: toFee(old.monthlyFee, old.yearlyFee),
    })),
  };
}

function toFee(monthly: number, yearly: number) {
  if (monthly === 0 && yearly === 0) return null;
  if (yearly === 0) return { amount: monthly, periodicity: 12 };
  return { amount: roundToCents(monthly * 12 + yearly), periodicity: 1 };
}

/** Products of the old initial list that are now plans or brackets of a single one. */
const UNGROUPED = /^(rev-.+|bunq-.+|b100-health(-condiciones)?|myinvestor-(12|3|corriente))$/;

export const isUngrouped = (id: string) => UNGROUPED.test(id);
