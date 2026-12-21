import { describe, expect, it } from "vitest";
import { keepLeaving, placeBlocks, type Block } from "./staircaseLayout";

const block = (id: string, share = 0.5, rate: number | null = 0.02): Block => ({ id, share, rate });
const order = (blocks: Block[]) => blocks.map(({ id, leaving }) => (leaving ? `-${id}` : id)).join(" ");

describe("keepLeaving", () => {
  it("keeps a removed block after the one it followed", () => {
    expect(order(keepLeaving([block("a"), block("c")], [block("a"), block("b"), block("c")]))).toBe("a -b c");
    expect(order(keepLeaving([block("b")], [block("a"), block("b")]))).toBe("-a b");
  });

  it("keeps several removed blocks in order, also when the rest are reordered", () => {
    const shown = [block("a"), block("b"), block("c"), block("d")];
    expect(order(keepLeaving([block("d"), block("a")], shown))).toBe("d a -b -c");
  });

  it("keeps a block that was already leaving, and brings it back if it returns", () => {
    const shown = keepLeaving([block("a")], [block("a"), block("b")]);
    expect(order(keepLeaving([block("a"), block("c")], shown))).toBe("a -b c");
    expect(order(keepLeaving([block("a"), block("b")], shown))).toBe("a b");
  });
});

describe("placeBlocks", () => {
  it("shares out the width after the gaps and the minimum widths", () => {
    const [a, b] = placeBlocks([block("a", 0.25), block("b", 0.75)]);
    expect(a).toMatchObject({ left: "calc(0px + 0 * (100% - 8px))", width: "calc(3px + 0.25 * (100% - 8px))" });
    expect(b).toMatchObject({ left: "calc(5px + 0.25 * (100% - 8px))", width: "calc(3px + 0.75 * (100% - 8px))" });
  });

  it("closes a leaving block where its neighbors meet", () => {
    const [, leaving, next] = placeBlocks([block("a"), { ...block("b"), leaving: true }, block("c")]);
    expect(leaving.width).toBe("0px");
    expect(leaving.left).toBe(next.left);
  });

  it("scales the heights to the best return that stays", () => {
    const height = (share: number) => `calc(${share} * (100% - var(--rate-height)))`;
    const blocks = [{ ...block("best", 0.5, 0.04), leaving: true }, block("a", 0.4, 0.02), block("b", 0.4, 0.01)];
    const placed = placeBlocks([...blocks, block("loss", 0.1, -0.5), block("empty", 0.1, null)]);
    expect(placed.map((p) => p.height)).toEqual([height(1), height(1), height(0.5), height(0), "100%"]);
  });
});
