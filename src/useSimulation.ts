import { useEffect, useState } from "react";
import { emptySplit, simulate, type Product, type Simulation, type Split } from "./calc";
// Inline, so that it still starts in a tab that was open during a new deployment.
import SplitWorker from "./split.worker?worker&inline";

/** Below this, a message would only flicker. */
const SLOW_MS = 400;

/** Ready for the next calculation. A busy one is terminated instead. */
let idleWorker: Worker | undefined;

/**
 * Rates and products are always current. The money comes from a worker, so until it
 * answers it is the last split, or the empty one if there is none.
 */
export function useSimulation(
  products: Product[],
  total: number | null,
  taxRate: number,
): { simulation: Simulation; status: "ready" | "slow" | "failed" } {
  // Text, because saving a change emits the same data again in new objects.
  const input = JSON.stringify([products, total, taxRate]);
  const [answer, setAnswer] = useState<{ input: string; split: Split }>();
  const [problem, setProblem] = useState<{ input: string; status: "slow" | "failed" }>();

  useEffect(() => {
    const worker = idleWorker ?? new SplitWorker();
    idleWorker = undefined;
    let busy = true;
    const timer = setTimeout(() => setProblem({ input, status: "slow" }), SLOW_MS);

    worker.onmessage = ({ data: split }: MessageEvent<Split>) => {
      busy = false;
      idleWorker = worker;
      clearTimeout(timer);
      setAnswer({ input, split });
    };
    worker.onerror = (event) => {
      console.error(event.message);
      clearTimeout(timer);
      setProblem({ input, status: "failed" });
    };
    worker.postMessage(JSON.parse(input));

    return () => {
      clearTimeout(timer);
      if (busy) worker.terminate();
    };
  }, [input]);

  const split = total === null ? emptySplit : (answer?.split ?? emptySplit);
  const pending = answer?.input !== input;
  return {
    simulation: simulate(products, taxRate, split),
    status: pending && problem?.input === input ? problem.status : "ready",
  };
}
