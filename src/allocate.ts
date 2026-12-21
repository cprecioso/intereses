import { solve } from "yalps";

interface Bracket {
  /** Euros that fit. Infinity = no limit. */
  size: number;
  /** Yearly return as a fraction, before fees. */
  rate: number;
}

/** Something that can hold money. */
export interface Option {
  /** They fill in this order. */
  brackets: Bracket[];
  /** It holds nothing, or at least this. */
  min: number;
  /** Euros a year, paid in full if it holds any money. */
  fee: number;
  /** Index of the plan it needs. null = none. */
  plan: number | null;
}

export interface PlanOption {
  /** At most one plan of each provider can be used. */
  provider: string;
  /** Euros a year, paid once if any of its options is used. */
  fee: number;
}

interface Allocation {
  /** Euros in each option, in the order given. */
  amounts: number[];
  /** Yearly euros, after fees. */
  interest: number;
  /** False if the solver failed, so there may be something better. */
  optimal: boolean;
}

/** One way to use an option: a fixed amount, and room for more that is best filled by rate. */
interface Way {
  option: number;
  plan: number | null;
  fixed: number;
  /** What the fixed amount yields, minus the option's fee. */
  yields: number;
  room: Bracket[];
}

/** Yearly euros. Smaller differences are floating-point noise, and count as a tie. */
const TIE = 1e-6;

/**
 * Splits the total for the highest interest after fees. Money that no option
 * improves the result with stays out.
 *
 * On a tie, it does without the options that come last in the list.
 */
export function allocate(options: Option[], plans: PlanOption[], total: number): Allocation {
  let ways = options.flatMap((option, i) => getWays(option, i, total)).filter((way) => mostInterest(way, total) > 0);
  let best = findBest(options.length, ways, plans, total);
  for (let i = options.length - 1; i >= 0 && best.optimal; i--) {
    const others = ways.filter((way) => way.option !== i);
    if (best.amounts[i] > 0) {
      const without = findBest(options.length, others, plans, total);
      if (!without.optimal || without.interest < best.interest - TIE) continue;
      best = without;
    }
    ways = others;
  }
  return best;
}

/**
 * The highest interest if this option has to be used: with its fee, its minimum, or money
 * in a bracket that pays more than the one before. null = the total isn't enough for it.
 */
export function interestUsing(option: number, options: Option[], plans: PlanOption[], total: number): number | null {
  const canBeEmpty = !isDecision(options[option]);
  const ways = options
    .flatMap((option, i) => getWays(option, i, total))
    .filter((way) =>
      way.option === option ? canBeEmpty || way.fixed > 0 || way.yields < 0 : mostInterest(way, total) > 0,
    );
  if (!ways.some((way) => way.option === option)) return null;
  const { optimal, interest } = findBest(options.length, ways, plans, total, option);
  return optimal ? interest : null;
}

/** True if using the option is a yes/no decision by itself, and not only a matter of rates. */
export function isDecision(option: Option): boolean {
  return option.fee > 0 || option.min > 0 || getStarts(option.brackets).length > 1;
}

/** The brackets that pay more than the one before. To use one of them, the ones before have to be full. */
function getStarts(brackets: Bracket[]): number[] {
  return [...brackets.keys()].filter((i) => i === 0 || brackets[i].rate > brackets[i - 1].rate);
}

function getWays({ brackets, min, fee, plan }: Option, option: number, total: number): Way[] {
  const starts = getStarts(brackets);
  const least = roundToCents(min);
  return starts
    .map((start, n) => {
      const way: Way = { option, plan, fixed: 0, yields: -fee, room: [] };
      brackets.slice(0, starts[n + 1]).forEach(({ size, rate }, i) => {
        const fixed = i < start ? size : Math.min(size, Math.max(0, least - way.fixed));
        way.fixed = roundToCents(way.fixed + fixed);
        way.yields += fixed > 0 ? fixed * rate : 0;
        if (size > fixed) way.room.push({ size: size - fixed, rate });
      });
      return way;
    })
    .filter(({ fixed }) => fixed >= least && fixed <= total);
}

function mostInterest({ fixed, yields, room }: Way, total: number): number {
  let left = total - fixed;
  return room.reduce((interest, { size, rate }) => {
    const amount = Math.min(left, size);
    left -= amount;
    return interest + amount * rate;
  }, yields);
}

/**
 * A mixed-integer program: a continuous variable for how full each bracket is, and a
 * yes/no one for each plan and for each way to use an option that has a fixed amount,
 * a fee or alternatives. Everything is relative to the total, because the solver gets
 * large totals wrong if the model is in euros.
 */
function findBest(count: number, ways: Way[], plans: PlanOption[], total: number, required?: number): Allocation {
  const constraints = new Map<string, { min?: number; max?: number }>([["total", { max: 1 }]]);
  const variables = new Map<string, Record<string, number>>();
  const binaries: string[] = [];
  const objectiveScale = 10_000 / total;

  plans.forEach(({ provider, fee }, p) => {
    if (!ways.some((way) => way.plan === p)) return;
    constraints.set(`provider ${provider}`, { max: 1 });
    variables.set(`plan ${p}`, { interest: -fee * objectiveScale, [`provider ${provider}`]: 1 });
    binaries.push(`plan ${p}`);
  });

  ways.forEach((way, w) => {
    const { option, plan, fixed, yields, room } = way;
    let gate = plan === null ? undefined : variables.get(`plan ${plan}`);
    if (isYesNo(way, ways)) {
      // At most one way of each option, and none without its plan.
      constraints.set(`option ${option}`, { max: gate ? 0 : 1 });
      if (gate) gate[`option ${option}`] = -1;
      gate = { interest: yields * objectiveScale, total: fixed / total, [`option ${option}`]: 1 };
      variables.set(`way ${w}`, gate);
      binaries.push(`way ${w}`);
    }
    if (option === required && gate) {
      constraints.set("required", { min: 1 });
      gate.required = 1;
    }
    room.forEach(({ size, rate }, i) => {
      const most = Math.min(size, total);
      const limit = `room ${w} ${i}`;
      constraints.set(limit, { max: gate ? 0 : 1 });
      if (gate) gate[limit] = -1;
      variables.set(limit, { interest: rate * most * objectiveScale, total: most / total, [limit]: 1 });
    });
  });

  const solution = solve(
    { direction: "maximize", objective: "interest", constraints, variables, binaries },
    { maxIterations: Infinity },
  );
  const yes = new Set(solution.variables.filter(([, value]) => value > 0.5).map(([name]) => name));
  const chosen = ways.filter(
    (way, w) => (way.plan === null || yes.has(`plan ${way.plan}`)) && (!isYesNo(way, ways) || yes.has(`way ${w}`)),
  );
  const fees = plans.reduce((sum, { fee }, p) => sum + (yes.has(`plan ${p}`) ? fee : 0), 0);
  return fill(count, chosen, fees, total, solution.status === "optimal");
}

function isYesNo({ option, fixed, yields }: Way, ways: Way[]): boolean {
  return fixed > 0 || yields < 0 || ways.filter((way) => way.option === option).length > 1;
}

/** Once the yes/no decisions are made, filling by rate is optimal, and exact to the cent. */
function fill(count: number, chosen: Way[], fees: number, total: number, optimal: boolean): Allocation {
  const amounts = Array<number>(count).fill(0);
  let left = total;
  let interest = -fees;
  for (const { option, fixed, yields } of chosen) {
    amounts[option] = fixed;
    left = roundToCents(left - fixed);
    interest += yields;
  }
  const room = chosen.flatMap(({ option, room }) => room.map((bracket) => ({ option, ...bracket })));
  for (const { option, size, rate } of room.sort((a, b) => b.rate - a.rate)) {
    if (rate <= 0) break;
    const amount = Math.min(left, size);
    amounts[option] = roundToCents(amounts[option] + amount);
    left = roundToCents(left - amount);
    interest += amount * rate;
  }
  return { amounts, interest, optimal };
}

/** Without this, a leftover like 1e-14 € would "fund" a product and charge its fee. */
export function roundToCents(euros: number): number {
  return Math.round(euros * 100) / 100;
}
