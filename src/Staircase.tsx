import { defineChart, rect, text } from "@tanstack/charts";
import { decorative } from "@tanstack/charts/mark/decorative";
import { Chart } from "@tanstack/charts/react";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { scaleOrdinal } from "@tanstack/charts/scales/ordinal";
import { tooltip } from "@tanstack/charts/tooltip";
import { useMemo } from "react";
import type { Simulation } from "./calc";
import { formatEuros, formatPercent } from "./numbers";

interface Props {
  simulation: Simulation;
  total: number;
}

interface Step {
  id: string;
  name: string;
  /** Where its money starts and ends in the total. */
  start: number;
  end: number;
  amount: number;
  interest: number;
  /** null for the money that no product takes. */
  rate: number | null;
}

const wholeEuros = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
  useGrouping: "always",
  maximumFractionDigits: 0,
});

/**
 * One step per funded product: the width is its money and the height is what that
 * money really yields, so the area is the interest.
 */
export function Staircase({ simulation, total }: Props) {
  // Saving a change emits the same data again. A new definition would cut the transition short.
  const data = JSON.stringify(getSteps(simulation));
  const { definition, description } = useMemo(() => {
    const steps: Step[] = JSON.parse(data);
    return { definition: defineSteps(steps, total), description: steps.map(describe).join("; ") };
  }, [data, total]);
  return (
    <Chart
      className="staircase"
      definition={definition}
      height={260}
      ariaLabel="Reparto del dinero"
      ariaDescription={description}
    />
  );
}

function getSteps({ results, unallocated }: Simulation): Step[] {
  let end = 0;
  const steps = results
    .filter((result) => result.allocated > 0)
    .map(({ product: { id, name }, allocated: amount, interest }): Step => {
      const start = end;
      end += amount;
      return { id, name, start, end, amount, interest, rate: interest / amount };
    });
  if (unallocated > 0) {
    steps.push({
      id: "unallocated",
      name: "Sin repartir",
      start: end,
      end: end + unallocated,
      amount: unallocated,
      interest: 0,
      rate: null,
    });
  }
  return steps;
}

function describe({ name, amount, rate }: Step): string {
  return rate === null
    ? `${name}, ${formatEuros(amount)}`
    : `${name}, ${formatEuros(amount)} al ${formatPercent(rate)}`;
}

function defineSteps(steps: Step[], total: number) {
  const rates = steps.map((step) => step.rate ?? 0);
  const best = Math.max(0, ...rates);
  // A fee on very little money can lose many times the amount. Cutting that short keeps the rest visible.
  const worst = Math.max(Math.min(0, ...rates), best > 0 ? -best / 2 : -Infinity);
  const height = ({ rate }: Step) => (rate === null ? best : Math.max(rate, worst));
  const labelHeight = ({ rate }: Step) => Math.max(0, rate ?? 0);

  const chart = defineChart(({ width }) => {
    const label = (step: Step, content: string) => fit(content, (step.amount / total) * (width - 60));
    return {
      marks: [
        rect(steps, {
          x1: "start",
          x2: "end",
          y1: () => 0,
          y2: height,
          key: "id",
          color: ({ rate }) => (rate === null ? "idle" : rate < 0 ? "loss" : "gain"),
        }),
        decorative(
          text(steps, {
            x: "start",
            y: labelHeight,
            key: "id",
            text: (step) => label(step, step.name),
            anchor: "start",
            dx: 2,
            dy: -26,
            fontSize: 13,
            fontWeight: 600,
          }),
        ),
        decorative(
          text(steps, {
            x: "start",
            y: labelHeight,
            key: "id",
            text: (step) => label(step, step.rate === null ? wholeEuros.format(step.amount) : formatPercent(step.rate)),
            anchor: "start",
            dx: 2,
            dy: -10,
            fontSize: 13,
          }),
        ),
      ],
      color: {
        scale: scaleOrdinal<string, string>()
          .domain(["gain", "loss", "idle"])
          .range(["var(--step)", "var(--danger)", "var(--idle)"]),
      },
      scales: {
        x: { scale: scaleLinear().domain([0, total]), axis: { ticks: { format: wholeEuros.format } } },
        y: {
          scale: scaleLinear().domain([worst, best]),
          grid: true,
          axis: { ticks: { count: 4, format: formatPercent } },
        },
      },
    };
  });

  return defineChart(chart, {
    svgAnimation: { duration: 350, easing: "ease-out" },
    focus: "nearest-x",
    tooltip: {
      use: tooltip,
      format: ({ datum }) =>
        datum.rate === null
          ? `${datum.name}\n${formatEuros(datum.amount)}`
          : `${datum.name}\n${formatEuros(datum.amount)}\n${formatEuros(datum.interest)} al año (${formatPercent(datum.rate)})`,
    },
  });
}

/** The library doesn't shorten labels. This is roughly what fits. */
function fit(label: string, width: number): string | null {
  const length = Math.floor((width - 4) / 7.5);
  if (label.length <= length) return label;
  return length < 6 ? null : `${label.slice(0, length - 1).trimEnd()}…`;
}
