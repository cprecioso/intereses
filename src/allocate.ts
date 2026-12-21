import { solve } from "yalps";

/** Something that can hold money. */
interface Option {
  /** Yearly return as a fraction, before the fee. */
  rate: number;
  /** Most euros it accepts. Infinity = no limit. */
  capacity: number;
  /** Euros a year, paid in full if it holds any money. */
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

/** Yearly euros. Smaller differences are floating-point noise, and count as a tie. */
const TIE = 1e-6;

/**
 * Splits the total for the highest interest after fees. Money that no option
 * improves the result with stays out.
 *
 * On a tie, it does without the options that come last in the list.
 */
export function allocate(options: Option[], total: number): Allocation {
  const usable = options.map((option) => option.rate * Math.min(option.capacity, total) > option.fee);
  let best = findBest(options, usable, total);
  for (let i = options.length - 1; i >= 0 && best.optimal; i--) {
    if (!usable[i]) continue;
    usable[i] = false;
    if (best.amounts[i] === 0) continue;
    const without = findBest(options, usable, total);
    if (without.optimal && without.interest >= best.interest - TIE) best = without;
    else usable[i] = true;
  }
  return best;
}

/**
 * A mixed-integer program: a continuous variable for how full each option is, and a
 * yes/no one for each fee. Everything is relative to the total, because the solver
 * gets large totals wrong if the model is in euros.
 */
function findBest(options: Option[], usable: boolean[], total: number): Allocation {
  if (!usable.includes(true)) return fill(options, usable, total, true);

  const constraints = new Map([["total", { max: 1 }]]);
  const variables = new Map<string, Record<string, number>>();
  const binaries: string[] = [];
  const objectiveScale = 10_000 / total;

  options.forEach(({ rate, capacity, fee }, i) => {
    if (!usable[i]) return;
    const most = Math.min(capacity, total);
    variables.set(`filled${i}`, { interest: rate * most * objectiveScale, total: most / total, [`limit${i}`]: 1 });
    // filled <= 1, or filled <= paid if there is a fee.
    constraints.set(`limit${i}`, { max: fee > 0 ? 0 : 1 });
    if (fee > 0) {
      variables.set(`paid${i}`, { interest: -fee * objectiveScale, [`limit${i}`]: -1 });
      binaries.push(`paid${i}`);
    }
  });

  const solution = solve(
    { direction: "maximize", objective: "interest", constraints, variables, binaries },
    { maxIterations: Infinity },
  );
  const chosen = new Set(solution.variables.map(([name]) => name));
  return fill(
    options,
    options.map(({ fee }, i) => usable[i] && (fee === 0 || chosen.has(`paid${i}`))),
    total,
    solution.status === "optimal",
  );
}

/** Once the fees are decided, filling by rate is optimal, and exact to the cent. */
function fill(options: Option[], chosen: boolean[], total: number, optimal: boolean): Allocation {
  const amounts = options.map(() => 0);
  let left = total;
  let interest = 0;
  const byRate = [...options.keys()].filter((i) => chosen[i]).sort((a, b) => options[b].rate - options[a].rate);
  for (const i of byRate) {
    const { rate, capacity, fee } = options[i];
    amounts[i] = Math.min(left, capacity);
    left = roundToCents(left - amounts[i]);
    if (amounts[i] > 0) interest += amounts[i] * rate - fee;
  }
  return { amounts, interest, optimal };
}

/** Without this, a leftover like 1e-14 € would "fund" a product and charge its fee. */
export function roundToCents(euros: number): number {
  return Math.round(euros * 100) / 100;
}
