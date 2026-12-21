import { allocate, interestUsing, roundToCents, type Option, type PlanOption } from "./allocate";
import { getAccounts, hasPlanChoice, type Account, type Amount, type Fee, type Plan, type Product } from "./schemas";

/** What the first 6.000 € of savings income a year pay in Spain (articles 66 and 76 of the Ley del IRPF). */
export const TAX_RATE = 0.19;

/** What an account or a plan gets. */
export interface Share {
  allocated: number;
  /** Yearly, after tax and before fees. */
  interest: number;
  /** Yearly. A plan's include those of its accounts, but not the other way around. */
  fees: number;
}

/** Why an account gets no money, when its rate suggests it should. */
export type Skipped =
  | { reason: "no-return" }
  /** The total isn't enough. */
  | { reason: "minimum" }
  /** `loss` is how much less everything would yield together if it were used, and `fee`, what it would cost. */
  | { reason: "loss"; loss: number; fee: number; otherPlan: string | null };

export interface Split {
  /** The money to split. null = the user hasn't said yet. */
  total: number | null;
  /** By account or plan id. Only those with money. */
  shares: Record<string, Share>;
  /** By account id. */
  skipped: Record<string, Skipped>;
  allocated: number;
  unallocated: number;
  fees: number;
  /** After fees. */
  interest: number;
  /** False if a better split may exist. */
  optimal: boolean;
}

export interface BracketRate {
  from: Amount;
  /** Euros that fit. 0 = it starts over the account's maximum. Infinity = no limit. NaN = a value is missing. */
  size: number;
  /** Yearly return after tax and before fees. */
  rate: number;
}

/** An account or, until the user chooses its plan, a whole provider. */
export interface Row {
  /** The account's or, where the user chooses the plan, the provider's: it's the same row whatever they choose. */
  id: string;
  product: Product;
  plan?: Plan;
  account?: Account;
  /** Just one if the account has a single rate. */
  brackets: BracketRate[];
  /**
   * After tax and before fees. With brackets, it's the average for the money it has or, without any, for its
   * maximum. undefined = a value is missing.
   */
  rate?: number;
  yearlyFee: number;
  /** The plan's, if it has more accounts. */
  sharedFee: number;
  share?: Share;
  skipped?: Skipped;
}

export interface Simulation extends Split {
  products: Product[];
  /** First the ones with no rate yet, and then the highest rate first. */
  rows: Row[];
}

export const emptySplit: Split = {
  total: null,
  shares: {},
  skipped: {},
  allocated: 0,
  unallocated: 0,
  fees: 0,
  interest: 0,
  optimal: true,
};

export function toTae(interest: number, periodicity: number): number {
  return (1 + interest / periodicity) ** periodicity - 1;
}

export function toTin(tae: number, periodicity: number): number {
  return periodicity * ((1 + tae) ** (1 / periodicity) - 1);
}

/** The accounts that the user hasn't turned off, by themselves or with their plan or provider. */
export function getActiveAccounts(products: Product[], excluded: string[]) {
  return products
    .flatMap(getAccounts)
    .filter(
      ({ account, parent }) =>
        ![account.id, parent?.plan.id, parent?.provider.id].some((id) => id !== undefined && excluded.includes(id)),
    );
}

/** Can take long with many similar fees, so it runs in a worker. */
export function splitMoney(products: Product[], total: number | null, excluded: string[]): Split {
  if (total === null) return emptySplit;
  const accounts = getActiveAccounts(products, excluded);
  const plans = products.flatMap((product) => (product.kind === "provider" ? product.plans : []));
  const planOptions = products.flatMap((product): PlanOption[] =>
    product.kind === "provider" ? product.plans.map(({ fee }) => ({ provider: product.id, fee: perYear(fee) })) : [],
  );
  const options = accounts.map(({ account, parent }): Option => ({
    brackets: getBrackets(account).filter(({ size }) => size > 0),
    min: toNumber(account.min ?? 0),
    fee: perYear(account.fee),
    plan: parent ? plans.indexOf(parent.plan) : null,
  }));
  const { amounts, interest, optimal } = allocate(options, planOptions, total);
  const allocated = roundToCents(amounts.reduce((sum, amount) => sum + amount, 0));
  const unallocated = roundToCents(total - allocated);

  const gross = options.map(({ brackets }, i) => getInterest(brackets, amounts[i]));
  const lowestUsedRate = Math.min(...gross.flatMap((interest, i) => (amounts[i] > 0 ? [interest / amounts[i]] : [])));

  const shares: Record<string, Share> = {};
  const addShare = (id: string, i: number, fees: number) => {
    const old = shares[id] ?? { allocated: 0, interest: 0, fees };
    shares[id] = {
      allocated: roundToCents(old.allocated + amounts[i]),
      interest: old.interest + gross[i],
      fees: old.fees + options[i].fee,
    };
  };
  accounts.forEach(({ account, parent }, i) => {
    if (amounts[i] === 0) return;
    addShare(account.id, i, 0);
    if (parent) addShare(parent.plan.id, i, perYear(parent.plan.fee));
  });

  function whySkipped(i: number, total: number): Skipped | null {
    const { brackets, min, fee, plan } = options[i];
    const bestRate = Math.max(...brackets.map(({ rate }) => rate));
    if (bestRate <= 0) return unallocated > 0 ? { reason: "no-return" } : null;
    if (!optimal || (unallocated === 0 && bestRate <= lowestUsedRate + 1e-9)) return null;
    const usedPlan = plans.find(
      ({ id }, p) => plan !== null && shares[id] && planOptions[p].provider === planOptions[plan].provider,
    );
    const otherPlan = usedPlan && usedPlan !== accounts[i].parent?.plan ? usedPlan.name : null;
    const newFee = fee + (plan !== null && usedPlan !== accounts[i].parent?.plan ? planOptions[plan].fee : 0);
    if (!otherPlan && newFee === 0 && min === 0) return null;
    const other = interestUsing(i, options, planOptions, total);
    if (other === null) return min > total ? { reason: "minimum" } : null;
    return { reason: "loss", loss: Math.max(0, interest - other), fee: newFee, otherPlan };
  }

  const skipped: Record<string, Skipped> = {};
  accounts.forEach(({ account }, i) => {
    const reason = amounts[i] === 0 && whySkipped(i, total);
    if (reason) skipped[account.id] = reason;
  });
  const fees = roundToCents(gross.reduce((sum, interest) => sum + interest, 0) - interest);
  return { total, shares, skipped, allocated, unallocated, fees, interest, optimal };
}

/** Puts a split, which can be from before the last change, next to the current products. */
export function simulate(products: Product[], split: Split): Simulation {
  const rows = products.flatMap((product): Row[] => {
    const accounts = getAccounts(product);
    if (accounts.length === 0) return [{ id: product.id, product, brackets: [], yearlyFee: 0, sharedFee: 0 }];
    return accounts.map(({ account, parent }) => {
      const plan = parent?.plan;
      const planFee = perYear(plan?.fee ?? null);
      const isShared = plan !== undefined && plan.accounts.length > 1;
      const brackets = getBrackets(account);
      const share: Share | undefined = split.shares[account.id];
      return {
        id: hasPlanChoice(product) && !isShared ? product.id : account.id,
        product,
        plan,
        account,
        brackets,
        rate: getRate(brackets, share?.allocated),
        yearlyFee: perYear(account.fee) + (isShared ? 0 : planFee),
        sharedFee: isShared ? planFee : 0,
        share,
        skipped: split.skipped[account.id],
      };
    });
  });
  // The sort is stable, so ties keep the list's order.
  rows.sort((a, b) => (b.rate ?? Infinity) - (a.rate ?? Infinity) || 0);
  return { ...split, products, rows };
}

export function getRate(
  brackets: BracketRate[],
  amount = brackets.reduce((sum, { size }) => sum + size, 0),
): number | undefined {
  const last = brackets[brackets.length - 1];
  if (brackets.length === 1 || amount === Infinity) return last.rate;
  const rate = round(getInterest(brackets, amount) / amount);
  return Number.isNaN(rate) ? undefined : rate;
}

function getInterest(brackets: Option["brackets"], amount: number): number {
  let left = amount;
  return brackets.reduce((interest, { size, rate }) => {
    const part = Math.min(left, size);
    left -= part;
    return interest + part * rate;
  }, 0);
}

function perYear(fee: Fee | null): number {
  return fee ? fee.amount * fee.periodicity : 0;
}

/** A reference is still there only if its value is missing. */
const toNumber = (amount: Amount) => (typeof amount === "number" ? amount : NaN);

/** Drops floating-point noise, so that equal returns count as a tie. */
const round = (rate: number) => Math.round(rate * 1e12) / 1e12;

export function getBrackets(account: Account): BracketRate[] {
  const { rate, paymentPeriodicity, taxTiming } = account;
  const max = toNumber(account.max ?? Infinity);
  const brackets = typeof rate.interest === "number" ? [{ from: 0, interest: rate.interest }] : rate.interest;
  return brackets.map(({ from, interest }, i) => {
    const tae = toTae(interest, rate.periodicity);
    const tin = toTin(tae, paymentPeriodicity);
    return {
      from,
      size: Math.max(0, Math.min(toNumber(brackets[i + 1]?.from ?? Infinity), max) - toNumber(from)),
      rate: round(taxTiming === "payment" ? toTae(tin * (1 - TAX_RATE), paymentPeriodicity) : tae * (1 - TAX_RATE)),
    };
  });
}
