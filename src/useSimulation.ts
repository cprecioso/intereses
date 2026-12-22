import { useDebouncedValue } from "@mantine/hooks";
import { useEffect, useMemo, useState } from "react";
import { emptySplit, simulate, type Simulation, type Split, type splitMoney } from "./calc";
import type { Product } from "./schemas";
import SplitWorker from "./split.worker?worker";

type SplitInput = Parameters<typeof splitMoney>;

/** Waits for a pause in typing, so that each key doesn't start a worker. */
const DEBOUNCE_MS = 200;

/** Below this, a message would only flicker. */
const SLOW_MS = 400;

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
  /** False until the worker answers for the first time, even if there is no total. */
  answered: boolean;
  status: "ready" | "slow" | "failed";
}

export function useSimulation(products: Product[], total: number | null, excluded: string[]): CurrentSimulation {
  // Text, so that the same data in new objects counts as the same input.
  const input = JSON.stringify([products, total, excluded] satisfies SplitInput);
  const [settledInput] = useDebouncedValue(input, DEBOUNCE_MS);
  const [answer, setAnswer] = useState<{ input: string; split: Split }>();
  const [problem, setProblem] = useState<{ input: string; status: "slow" | "failed" }>();

  useEffect(() => {
    const worker = new SplitWorker();
    const timer = setTimeout(() => setProblem({ input: settledInput, status: "slow" }), SLOW_MS);

    worker.onmessage = ({ data: split }: MessageEvent<Split>) => setAnswer({ input: settledInput, split });
    worker.onerror = (event) => {
      console.error(event.message);
      clearTimeout(timer);
      setProblem({ input: settledInput, status: "failed" });
    };
    worker.postMessage(JSON.parse(settledInput));

    return () => {
      clearTimeout(timer);
      worker.terminate();
    };
  }, [settledInput]);

  const lastSplit = useMemo(() => {
    if (!answer || answer.split.total === null) return null;
    const [products]: SplitInput = JSON.parse(answer.input);
    return simulate(products, answer.split);
  }, [answer]);

  const split = total === null ? emptySplit : (answer?.split ?? emptySplit);
  const pending = answer?.input !== input;
  return {
    simulation: simulate(products, split),
    lastSplit,
    answered: answer !== undefined,
    status: pending && problem?.input === input ? problem.status : "ready",
  };
}
