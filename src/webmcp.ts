import type { Product } from "./schemas";

/** Opens the dialog to save a product, new if there is no `id`. Gives what the user saved, or undefined. */
export type Review = (product: Product, id?: string) => Promise<Product | undefined>;

export interface Tool {
  name: string;
  description: string;
  inputSchema: object;
  outputSchema: object;
  annotations: { readOnlyHint?: boolean; consequentialHint?: boolean; untrustedContentHint?: boolean };
  execute: (input: unknown, options?: { signal?: AbortSignal }) => Promise<object>;
}

interface ToolRegistry {
  registerTool: (tool: object, options: { signal: AbortSignal }) => Promise<void>;
  waitForToolsUntil?: (promise: Promise<unknown>) => void;
}

/**
 * Offers the app to the browser's AI agent, if it has WebMCP (https://webmachinelearning.github.io/webmcp/).
 * The draft has it in `window.toolManager`, and Chrome 159 in `document.modelContext`, with a flatter tool.
 */
export async function registerTools(review: Review, signal: AbortSignal) {
  const { toolManager } = window as { toolManager?: ToolRegistry };
  const registry = toolManager ?? (document as { modelContext?: ToolRegistry }).modelContext;
  if (!registry?.registerTool) return;

  const adapt = ({ name, execute, ...properties }: Tool) =>
    toolManager ? { name, execute, naturalLanguageProperties: properties } : { name, execute, ...properties };
  try {
    const registered = import("./tools").then(({ createTools }) =>
      Promise.all(createTools(review).map((tool) => registry.registerTool(adapt(tool), { signal }))),
    );
    registry.waitForToolsUntil?.(registered);
    await registered;
  } catch (error) {
    if (!signal.aborted) console.warn(error);
  }
}
