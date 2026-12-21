import type { CSSProperties } from "react";
import type { Simulation } from "./calc";
import { formatEuros, formatPercent } from "./numbers";

interface Props {
  simulation: Simulation;
  total: number;
}

/**
 * One step per funded product: the width is its money and the height is what that
 * money really yields, so the area is the interest.
 */
export function Staircase({ simulation, total }: Props) {
  const steps = simulation.results
    .filter((result) => result.allocated > 0)
    .map(({ product, allocated, interest }) => ({
      id: product.id,
      name: product.name,
      allocated,
      interest,
      rate: interest / allocated,
    }));
  const top = Math.max(0, ...steps.map((step) => step.rate));
  const description = steps
    .map((step) => `${step.name}, ${formatEuros(step.allocated)} al ${formatPercent(step.rate)}`)
    .join("; ");

  return (
    <div className="staircase" role="img" aria-label={`Reparto del dinero: ${description || "nada repartido"}.`}>
      {steps.map((step) => (
        <div key={step.id} className="step" style={{ flexGrow: step.allocated / total }}>
          <div className="step-area">
            <span className="step-rate">{formatPercent(step.rate)}</span>
            <div
              className={step.rate < 0 ? "step-fill loss" : "step-fill"}
              style={{ "--share": top > 0 ? Math.max(0, step.rate / top) : 0 } as CSSProperties}
            />
          </div>
          <div className="step-label">
            <strong>{step.name}</strong>
            <span>{formatEuros(step.allocated)}</span>
          </div>
          <div className="tooltip">
            <strong>{step.name}</strong>
            <span>{formatEuros(step.allocated)}</span>
            <span>
              {formatEuros(step.interest)} al año ({formatPercent(step.rate)})
            </span>
          </div>
        </div>
      ))}
      {simulation.unallocated > 0 && (
        <div className="step" style={{ flexGrow: simulation.unallocated / total }}>
          <div className="step-area">
            <div className="step-fill empty" />
          </div>
          <div className="step-label">
            <strong>Sin repartir</strong>
            <span>{formatEuros(simulation.unallocated)}</span>
          </div>
        </div>
      )}
    </div>
  );
}
