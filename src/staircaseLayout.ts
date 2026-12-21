/** Space between blocks, in pixels. */
export const GAP = 2;
/** Every block gets this much width before sharing out the rest, so that tiny ones can still be seen. */
const MIN_WIDTH = 3;

export interface Block {
  id: string;
  /** Fraction of the total money. */
  share: number;
  /** Net return, or null for the unallocated money. */
  rate: number | null;
  /** No longer in the data. It stays on screen while it shrinks. */
  leaving?: boolean;
}

/** CSS lengths, relative to the chart's size. */
export interface Placement {
  left: string;
  width: string;
  height: string;
}

/** The new blocks, plus those on screen that are not among them, each one still after the block it followed. */
export function keepLeaving<T extends Block>(next: T[], shown: T[]): T[] {
  const merged = [...next];
  shown.forEach((block, index) => {
    if (next.some(({ id }) => id === block.id)) return;
    const previous = shown[index - 1];
    const position = previous ? merged.findIndex(({ id }) => id === previous.id) + 1 : 0;
    merged.splice(position, 0, { ...block, leaving: true });
  });
  return merged;
}

/** Puts the blocks side by side. The leaving ones get no width, at the point where their neighbors meet. */
export function placeBlocks(blocks: Block[]): Placement[] {
  const staying = blocks.filter((block) => !block.leaving);
  const top = Math.max(0, ...staying.map((block) => block.rate ?? 0));
  const shared = `(100% - ${staying.length * (MIN_WIDTH + GAP) - GAP}px)`;
  let index = 0;
  let start = 0;
  return blocks.map(({ share, rate, leaving }) => {
    const left = `calc(${index * (MIN_WIDTH + GAP)}px + ${start} * ${shared})`;
    const height =
      rate === null ? "100%" : `calc(${top > 0 ? Math.min(1, Math.max(0, rate / top)) : 0} * (100% - var(--rate-height)))`;
    if (leaving) return { left, width: "0px", height };
    index += 1;
    start += share;
    return { left, width: `calc(${MIN_WIDTH}px + ${share} * ${shared})`, height };
  });
}
