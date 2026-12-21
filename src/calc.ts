import { allocate, interestUsing, isDecision, roundToCents, type Option, type PlanOption } from "./allocate";
import { getAccounts, type Account, type Amount, type Fee, type Plan, type Product, type Provider } from "./schemas";

/** What an account or a plan gets. */
export interface Share {
  allocated: number;
  /** Yearly interest on `allocated`, after tax and its own whole fee. */
  interest: number;
  /**
   * Why it gets no money, when its rate suggests it should. `loss` is how much less
   * everything would yield together if it were used, or null if the total isn't enough
   * for its minimum.
   */
  skipped: { reason: "loss"; loss: number | null } | { reason: "no-return" } | null;
}

export interface Split {
  /** The money to split. null = the user hasn't said yet. */
  total: number | null;
  /** By account or plan id. */
  shares: Record<string, Share>;
  allocated: number;
  unallocated: number;
  interest: number;
  /** False if a better split may exist. */
  optimal: boolean;
}

export interface BracketRates {
  from: Amount;
  /** Euros that fit. Infinity = no limit. NaN = it depends on a value that is missing. */
  size: number;
  tae: number;
  tin: number;
  /** Yearly return after tax and before fees. */
  netRate: number;
}

export interface AccountResult extends Share {
  account: Account;
  brackets: BracketRates[];
  yearlyFee: number;
}

export interface PlanResult extends Share {
  plan: Plan;
  yearlyFee: number;
  accounts: AccountResult[];
}

export type ProductResult = AccountResult | { provider: Provider; plans: PlanResult[] };

export interface Simulation extends Split {
  /** By the best net rate of their accounts, highest first. */
  results: ProductResult[];
}

export const emptySplit: Split = {
  total: null,
  shares: {},
  allocated: 0,
  unallocated: 0,
  interest: 0,
  optimal: true,
};

const noShare: Share = { allocated: 0, interest: 0, skipped: null };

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
export function splitMoney(products: Product[], total: number | null, taxRate: number, excluded: string[]): Split {
  if (total === null) return emptySplit;
  const accounts = getActiveAccounts(products, excluded);
  const plans = products.flatMap((product) => (product.kind === "provider" ? product.plans : []));
  const planOptions = products.flatMap((product): PlanOption[] =>
    product.kind === "provider" ? product.plans.map(({ fee }) => ({ provider: product.id, fee: perYear(fee) })) : [],
  );
  const options = accounts.map(({ account, parent }): Option => ({
    brackets: getBrackets(account, taxRate).map(({ size, netRate }) => ({ size, rate: netRate })),
    min: toNumber(account.min ?? 0),
    fee: perYear(account.fee),
    plan: parent ? plans.indexOf(parent.plan) : null,
  }));
  const { amounts, interest, optimal } = allocate(options, planOptions, total);
  const allocated = roundToCents(amounts.reduce((sum, amount) => sum + amount, 0));
  const unallocated = roundToCents(total - allocated);

  const gross = options.map(({ brackets }, i) => getInterest(brackets, amounts[i]));
  const lowestUsedRate = Math.min(...gross.flatMap((interest, i) => (amounts[i] > 0 ? [interest / amounts[i]] : [])));

  /** `indexes` are the options that would be enough to use. */
  function whySkipped(indexes: number[], total: number): Share["skipped"] {
    const bestRate = Math.max(...indexes.flatMap((i) => options[i].brackets.map(({ rate }) => rate)));
    if (bestRate <= 0) return unallocated > 0 ? { reason: "no-return" } : null;
    if (!optimal || (unallocated === 0 && bestRate <= lowestUsedRate + 1e-9)) return null;
    const others = indexes.map((i) => interestUsing(i, options, planOptions, total)).filter((other) => other !== null);
    return { reason: "loss", loss: others.length === 0 ? null : Math.max(0, interest - Math.max(...others)) };
  }

  const shares: Record<string, Share> = {};
  plans.forEach((plan, p) => {
    const indexes = [...options.keys()].filter((i) => options[i].plan === p);
    if (indexes.length === 0) return;
    const allocated = roundToCents(indexes.reduce((sum, i) => sum + amounts[i], 0));
    const fees = indexes.reduce((sum, i) => sum + (amounts[i] > 0 ? options[i].fee : 0), planOptions[p].fee);
    shares[plan.id] = {
      allocated,
      interest: allocated > 0 ? indexes.reduce((sum, i) => sum + gross[i], 0) - fees : 0,
      skipped: allocated > 0 ? null : whySkipped(indexes, total),
    };
  });
  accounts.forEach(({ account, parent }, i) => {
    // If its plan isn't used, the plan says why.
    const canBeSkipped = parent ? shares[parent.plan.id].allocated > 0 : true;
    shares[account.id] = {
      allocated: amounts[i],
      interest: amounts[i] > 0 ? gross[i] - options[i].fee : 0,
      skipped:
        amounts[i] === 0 && canBeSkipped && (isDecision(options[i]) || hasNoReturn(options[i]))
          ? whySkipped([i], total)
          : null,
    };
  });
  return { total, shares, allocated, unallocated, interest, optimal };
}

const hasNoReturn = ({ brackets }: Option) => brackets.every(({ rate }) => rate <= 0);

/** Puts a split, which can be from before the last change, next to the current products. */
export function simulate(products: Product[], taxRate: number, split: Split): Simulation {
  const getAccount = (account: Account): AccountResult => ({
    account,
    brackets: getBrackets(account, taxRate),
    yearlyFee: perYear(account.fee),
    ...(split.shares[account.id] ?? noShare),
  });
  const results = products.map((product): ProductResult =>
    product.kind === "account"
      ? getAccount(product)
      : {
          provider: product,
          plans: product.plans.map((plan) => ({
            plan,
            yearlyFee: perYear(plan.fee),
            accounts: plan.accounts.map(getAccount),
            ...(split.shares[plan.id] ?? noShare),
          })),
        },
  );
  // The sort is stable, so ties keep the list's order.
  results.sort((a, b) => getBestRate(b) - getBestRate(a));
  return { ...split, results };
}

function getBestRate(result: ProductResult): number {
  const accounts = "plans" in result ? result.plans.flatMap(({ accounts }) => accounts) : [result];
  return Math.max(...accounts.map(({ brackets }) => getFullRate(brackets)));
}

/** What an account yields when it's full, before fees. If a missing value decides it, its highest rate. */
function getFullRate(brackets: BracketRates[]): number {
  const last = brackets[brackets.length - 1];
  if (last.size === Infinity || brackets.length === 1) return last.netRate;
  const max = toNumber(last.from) + last.size;
  if (brackets.some(({ size }) => Number.isNaN(size))) return Math.max(...brackets.map(({ netRate }) => netRate));
  return brackets.reduce((sum, { size, netRate }) => sum + (size / max) * netRate, 0);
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

function getBrackets(account: Account, taxRate: number): BracketRates[] {
  const { rate, paymentPeriodicity, taxTiming } = account;
  const max = toNumber(account.max ?? Infinity);
  const brackets = typeof rate.interest === "number" ? [{ from: 0, interest: rate.interest }] : rate.interest;
  return brackets
    .filter(({ from }) => !(toNumber(from) >= max))
    .map(({ from, interest }, i) => {
      const tae = toTae(interest, rate.periodicity);
      const tin = toTin(tae, paymentPeriodicity);
      const netRate = taxTiming === "payment" ? toTae(tin * (1 - taxRate), paymentPeriodicity) : tae * (1 - taxRate);
      return {
        from,
        size: Math.min(toNumber(brackets[i + 1]?.from ?? Infinity), max) - toNumber(from),
        tae,
        tin,
        // Drops floating-point noise, so that equal returns count as a tie.
        netRate: Math.round(netRate * 1e12) / 1e12,
      };
    });
}
