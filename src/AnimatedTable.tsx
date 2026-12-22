import { Component, createRef, type ComponentProps } from "react";

const TIMING = { duration: 250, easing: "ease-out" };

interface Props extends ComponentProps<"table"> {
  /** False until the table has its first amounts, which can also change the order. */
  animated: boolean;
}

/** What is on the screen, in the middle of a move or not. */
interface Snapshot {
  top: number;
  opacity: string;
  height: number;
  widths: number[];
}

/**
 * Its rows slide when they change places, and fade when they come or go.
 * It's a class because no hook can measure the rows just before React changes them.
 */
export class AnimatedTable extends Component<Props, object, Map<HTMLTableRowElement, Snapshot>> {
  table = createRef<HTMLTableElement>();
  removed = createRef<HTMLTableSectionElement>();

  getRows() {
    return [...this.table.current!.rows].filter((row) => row.parentNode !== this.removed.current);
  }

  getTop(row: HTMLTableRowElement) {
    return row.getBoundingClientRect().top - this.table.current!.getBoundingClientRect().top;
  }

  getSnapshotBeforeUpdate() {
    return new Map(
      this.getRows().map((row) => [
        row,
        {
          top: this.getTop(row),
          opacity: getComputedStyle(row).opacity,
          height: row.offsetHeight,
          widths: [...row.cells].map((cell) => cell.getBoundingClientRect().width),
        },
      ]),
    );
  }

  componentDidUpdate({ animated }: Props, _: object, before: Map<HTMLTableRowElement, Snapshot>) {
    const rows = this.getRows();
    const oldRows = [...before.keys()];
    if (rows.length === oldRows.length && rows.every((row, i) => row === oldRows[i])) return;

    for (const row of rows) for (const animation of row.getAnimations()) animation.cancel();

    // A row can move while the user fills in its fields. This goes to its new place, before it slides there.
    document.activeElement?.closest("tbody :is(input, select)")?.scrollIntoView({ block: "nearest" });

    if (!animated || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const tops = rows.map((row) => this.getTop(row));
    rows.forEach((row, i) => {
      const { top, opacity } = before.get(row) ?? { top: tops[i], opacity: "0" };
      const distance = top - tops[i];
      if (Math.abs(distance) < 0.5 && opacity === "1") return;
      // With a background, because they pass over each other.
      const backgroundColor = "var(--row)";
      row.animate([{ transform: `translateY(${distance}px)`, opacity, backgroundColor }, { backgroundColor }], TIMING);
    });

    for (const [row, { top, opacity, height, widths }] of before) {
      if (row.isConnected) continue;
      // Otherwise, its options would still count as part of a group in use.
      for (const input of row.querySelectorAll("input")) input.removeAttribute("name");
      [...row.cells].forEach((cell, i) => (cell.style.width = `${widths[i]}px`));
      Object.assign(row.style, { top: `${top}px`, height: `${height}px` });
      this.removed.current!.append(row);
      row.animate({ opacity: [opacity, "0"] }, TIMING).onfinish = () => row.remove();
    }
  }

  render() {
    const { animated: _, children, ...props } = this.props;
    return (
      <table ref={this.table} {...props}>
        {children}
        <tbody ref={this.removed} className="removed" inert />
      </table>
    );
  }
}
