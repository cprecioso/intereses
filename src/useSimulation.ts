import { useEffect, useMemo, useState } from "react";
import { emptySplit, simulate, type Product, type Simulation, type Split, type splitMoney } from "./calc";
// Vite: `?worker` imports the file as a Web Worker, and `&inline` puts its code in the main
// JavaScript file. As a separate file, a new deployment would delete it while the page is open.
import SplitWorker from "./split.worker?worker&inline";

type SplitInput = Parameters<typeof splitMoney>;

/** Below this, a message would only flicker. */
const SLOW_MS = 400;

/** Ready for the next calculation. A busy one is terminated instead. */
let idleWorker: Worker | undefined;

interface CurrentSimulation {
  /**
   * With the current products and rates. The money comes from a worker, so until it
   * answers it is the last split, or the empty one if there is none.
   */
  simulation: Simulation;
  /**
   * The last split, with the products and rates it was made for. It only changes when
   * the worker answers, so the chart moves once per change. null = there is none yet.
   */
  lastSplit: Simulation | null;
  status: "ready" | "slow" | "failed";
}

export function useSimulation(products: Product[], total: number | null, taxRate: number): CurrentSimulation {
  // Text, so that the same data in new objects counts as the same input.
  const input = JSON.stringify([products, total, taxRate] satisfies SplitInput);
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

  const lastSplit = useMemo(() => {
    if (!answer || answer.split.total === null) return null;
    const [products, , taxRate]: SplitInput = JSON.parse(answer.input);
    return simulate(products, taxRate, answer.split);
  }, [answer]);

  const split = total === null ? emptySplit : (answer?.split ?? emptySplit);
  const pending = answer?.input !== input;
  return {
    simulation: simulate(products, taxRate, split),
    lastSplit,
    status: pending && problem?.input === input ? problem.status : "ready",
  };
}
