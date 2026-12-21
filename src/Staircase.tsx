import { defineChart, rect, text } from "@tanstack/charts";
import { decorative } from "@tanstack/charts/mark/decorative";
import { Chart } from "@tanstack/charts/react";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { scaleOrdinal } from "@tanstack/charts/scales/ordinal";
import { tooltip } from "@tanstack/charts/tooltip";
import { useMemo } from "react";
import type { Simulation } from "./calc";
import { getName } from "./names";
import { formatEuros, formatPercent } from "./numbers";

export const CHART_HEIGHT = 260;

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
 * One step per account or plan with money: the width is its money and the height is what
 * that money really yields, after the fee, so the area is the interest.
 */
export function Staircase({ simulation, total }: Props) {
  const { definition, description } = useMemo(() => {
    const steps = getSteps(simulation);
    return { definition: defineSteps(steps, total), description: steps.map(describe).join("; ") };
  }, [simulation, total]);
  return (
    <Chart
      className="staircase"
      definition={definition}
      height={CHART_HEIGHT}
      ariaLabel="Reparto del dinero"
      ariaDescription={description}
    />
  );
}

function getSteps({ products, shares, unallocated }: Simulation): Step[] {
  let end = 0;
  const steps = products
    .flatMap((product) =>
      product.kind === "provider"
        ? product.plans.map((plan) => ({
            id: plan.id,
            name: getName(product, plan, plan.accounts.length === 1 ? plan.accounts[0] : undefined),
          }))
        : [{ id: product.id, name: product.name }],
    )
    .filter(({ id }) => shares[id])
    .map(({ id, name }) => {
      const { allocated: amount, interest: beforeFees, fees } = shares[id];
      const interest = beforeFees - fees;
      return { id, name, amount, interest, rate: interest / amount };
    })
    .sort((a, b) => b.rate - a.rate)
    .map((step): Step => {
      const start = end;
      end += step.amount;
      return { ...step, start, end };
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
  // If no product gets money, any height will do for the unallocated block.
  const best = Math.max(0, ...rates) || 0.01;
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
