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

interface Props {
  /** null = there is none yet, and its place stays empty. */
  simulation: Simulation | null;
  total: number;
  height: number;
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
export default function Staircase({ simulation, total, height }: Props) {
  const chart = useMemo(() => {
    if (simulation === null) return null;
    const steps = getSteps(simulation);
    return { definition: defineSteps(steps, total), description: steps.map(describe).join("; ") };
  }, [simulation, total]);
  if (chart === null) return <div style={{ height }} />;
  return (
    <Chart
      className="staircase"
      definition={chart.definition}
      height={height}
      ariaLabel="Reparto del dinero"
      ariaDescription={chart.description}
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
    const labels = placeLabels(steps, (width - 60) / total, (step) => (labelHeight(step) / (best - worst)) * 160);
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
          text(labels, {
            x: "start",
            y: labelHeight,
            key: "id",
            text: "label",
            anchor: "start",
            dx: ({ isOneLine }) => (isOneLine ? 48 : 2),
            dy: ({ isOneLine, lift }) => (isOneLine ? -10 : -26) - lift,
            fontSize: 13,
            fontWeight: 600,
          }),
        ),
        decorative(
          text(labels, {
            x: "start",
            y: labelHeight,
            key: "id",
            text: ({ rate, amount }) => (rate === null ? wholeEuros.format(amount) : formatPercent(rate)),
            anchor: "start",
            dx: 2,
            dy: ({ lift }) => -10 - lift,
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

/**
 * A label can go over the lower steps to its right. If another label is in the way too soon,
 * it takes one line, with the rate first, above the ones it would cross.
 */
function placeLabels(steps: Step[], scale: number, getHeight: (step: Step) => number) {
  const right = steps[steps.length - 1]?.end * scale;
  return steps.reduceRight<(Step & { label: string; isOneLine: boolean; lift: number; x: number; top: number })[]>(
    (placed, step) => {
      const x = step.start * scale;
      const height = getHeight(step);
      const getRoom = (bottom: number) => (placed.find(({ top }) => top > bottom)?.x ?? Infinity) - x;
      const isOneLine = getRoom(height) < 50;
      const crossed = placed.filter((other) => isOneLine && other.x - x < 100);
      const bottom = Math.max(height, ...crossed.map(({ top }) => top));
      const room = Math.min(getRoom(bottom), right - x) - (isOneLine ? 46 : 0);
      const label = fit(step.name, room);
      return [{ ...step, label, isOneLine, lift: bottom - height, x, top: bottom + (isOneLine ? 16 : 32) }, ...placed];
    },
    [],
  );
}

/** The library doesn't shorten labels. This is roughly what fits, with a minimum. */
function fit(label: string, width: number): string {
  const length = Math.max(6, Math.floor((width - 4) / 7.5));
  return label.length <= length ? label : `${label.slice(0, length - 1).trimEnd()}…`;
}
