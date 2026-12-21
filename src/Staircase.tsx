import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Simulation } from "./calc";
import { formatEuros, formatPercent } from "./numbers";
import { GAP, keepLeaving, placeBlocks, type Block, type Placement } from "./staircaseLayout";

interface Props {
  simulation: Simulation;
  /** null folds the chart away. */
  total: number | null;
}

interface Step extends Block {
  name: string;
  amount: number;
  interest: number;
}

const TIMING = { duration: 350, easing: "cubic-bezier(0.25, 0.7, 0.3, 1)" };

/**
 * One step per funded product: the width is its money and the height is what that
 * money really yields, so the area is the interest.
 */
export function Staircase({ simulation, total }: Props) {
  const steps = useMemo(() => getSteps(simulation, total), [simulation, total]);
  const [{ latest, shown }, setState] = useState({ latest: steps, shown: steps });
  if (latest !== steps) {
    // Without a total, the last steps stay while the chart folds.
    setState({ latest: steps, shown: total === null ? shown : keepLeaving(steps, shown) });
  }

  const chart = useRef<HTMLDivElement>(null);
  const placements = placeBlocks(shown);
  useMotion(chart, shown, placements, () =>
    setState((state) => ({ ...state, shown: state.shown.filter((step) => !step.leaving) })),
  );

  const description = steps
    .filter((step) => step.rate !== null)
    .map((step) => `${step.name}, ${formatEuros(step.amount)} al ${formatPercent(step.rate!)}`)
    .join("; ");

  return (
    <div
      ref={chart}
      className={total === null ? "staircase folded" : "staircase"}
      role="img"
      aria-label={`Reparto del dinero: ${description || "nada repartido"}.`}
      aria-hidden={total === null}
    >
      {shown
        .map((step, index) => (
          <div
            key={step.id}
            data-id={step.id}
            className={["step", step.leaving && "leaving", index > 0 && index === shown.length - 1 && "last"]
              .filter(Boolean)
              .join(" ")}
            style={{ "--layer": shown.length - index } as CSSProperties}
          >
            <div className="step-area">
              {step.rate !== null && <span className="step-rate">{formatPercent(step.rate)}</span>}
              <div className={step.rate === null ? "step-fill empty" : step.rate < 0 ? "step-fill loss" : "step-fill"} />
            </div>
            <div className="step-label">
              <strong>{step.name}</strong>
              <span>{formatEuros(step.amount)}</span>
            </div>
            {step.rate !== null && (
              <div className="tooltip">
                <strong>{step.name}</strong>
                <span>{formatEuros(step.amount)}</span>
                <span>
                  {formatEuros(step.interest)} al año ({formatPercent(step.rate)})
                </span>
              </div>
            )}
          </div>
        ))
        // The order on screen comes from the placement. A fixed one here means no element is ever
        // moved in the document, which would cut its transitions.
        .sort((a, b) => (a.key! < b.key! ? -1 : 1))}
    </div>
  );
}

function getSteps({ results, unallocated }: Simulation, total: number | null): Step[] {
  if (total === null) return [];
  const steps = results
    .filter((result) => result.allocated > 0)
    .map(({ product, allocated, interest }): Step => ({
      id: product.id,
      name: product.name,
      share: allocated / total,
      rate: interest / allocated,
      amount: allocated,
      interest,
    }));
  if (unallocated > 0) {
    steps.push({ id: "unallocated", name: "Sin repartir", share: unallocated / total, rate: null, amount: unallocated, interest: 0 });
  }
  return steps;
}

/**
 * Moves every step from where it is on screen, even halfway through a previous move, to its new
 * placement. They all share one clock, so neighbors stay together, which separate CSS transitions
 * don't guarantee when a change interrupts another. Calls `onRest` when the leaving steps can go.
 */
function useMotion(
  chart: { current: HTMLDivElement | null },
  steps: Step[],
  placements: Placement[],
  onRest: () => void,
) {
  const running = useRef<Animation[]>(undefined);

  useLayoutEffect(() => {
    const nodes = new Map(Array.from(chart.current!.children, (node) => [(node as HTMLElement).dataset.id, node]));
    // There is nothing to move from on the first load, nor while the chart is folded.
    const still =
      running.current === undefined ||
      chart.current!.clientHeight === 0 ||
      matchMedia("(prefers-reduced-motion: reduce)").matches;

    let edge = 0;
    const moves = steps.map((step, index) => {
      const node = nodes.get(step.id) as HTMLElement;
      const fill = node.querySelector<HTMLElement>(".step-fill")!;
      const to = placements[index];
      // A new step grows from the edge of the previous one.
      let from: Placement = { left: `${edge}px`, width: "0px", height: to.height };
      if (node.style.width) {
        const { left, width } = getComputedStyle(node);
        from = { left, width, height: getComputedStyle(fill).height };
        edge = parseFloat(left) + parseFloat(width) + GAP;
      }
      return { node, fill, from, to };
    });

    running.current?.forEach((animation) => animation.cancel());
    running.current = moves.flatMap(({ node, fill, from, to }) => {
      node.style.left = to.left;
      node.style.width = to.width;
      fill.style.height = to.height;
      if (still) return [];
      return [
        node.animate({ left: [from.left, to.left], width: [from.width, to.width] }, TIMING),
        fill.animate({ height: [from.height, to.height] }, TIMING),
      ];
    });

    const last = running.current.at(-1);
    if (last) last.onfinish = onRest;
    else if (steps.some((step) => step.leaving)) onRest();
    // Saving a change can render it again: only a new placement is a reason to move.
  }, [JSON.stringify([steps.map((step) => step.id), placements])]);
}
