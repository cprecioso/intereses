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
  background: string;
  className: string;
  height: number;
  widths: number[];
  grid: Partial<CSSStyleDeclaration>;
}

/**
 * Its rows slide when they change places, and fade when they come or go. Their highlight fades too.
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
      this.getRows().map((row) => {
        const { opacity, backgroundColor, gridTemplateAreas, gridTemplateColumns } = getComputedStyle(row);
        return [
          row,
          {
            top: this.getTop(row),
            opacity,
            background: backgroundColor,
            className: row.className,
            height: row.offsetHeight,
            widths: [...row.cells].map((cell) => cell.getBoundingClientRect().width),
            grid: { gridTemplateAreas, gridTemplateColumns },
          },
        ];
      }),
    );
  }

  componentDidUpdate({ animated }: Props, _: object, before: Map<HTMLTableRowElement, Snapshot>) {
    const rows = this.getRows();
    const oldRows = [...before.keys()];
    const isSameOrder = rows.length === oldRows.length && rows.every((row, i) => row === oldRows[i]);
    if (isSameOrder && rows.every((row) => row.className === before.get(row)?.className)) return;

    for (const row of rows) for (const animation of row.getAnimations()) animation.cancel();

    // A row can move while the user fills in its fields. This goes to its new place, before it slides there.
    if (!isSameOrder) {
      document.activeElement?.closest("tbody :is(input, select)")?.scrollIntoView({ block: "nearest" });
    }

    if (!animated || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const after = rows.map((row) => ({ top: this.getTop(row), background: getComputedStyle(row).backgroundColor }));
    rows.forEach((row, i) => {
      const { top, opacity, background } = before.get(row) ?? { ...after[i], opacity: "0" };
      const distance = top - after[i].top;
      if (Math.abs(distance) < 0.5 && opacity === "1" && background === after[i].background) return;
      // Never transparent, because they pass over each other.
      const backgroundColor = background === "rgba(0, 0, 0, 0)" ? "var(--surface)" : background;
      row.animate(
        [{ transform: `translateY(${distance}px)`, opacity, backgroundColor }, { backgroundColor: "var(--row)" }],
        TIMING,
      );
    });

    for (const [row, { top, opacity, height, widths, grid }] of before) {
      if (row.isConnected) continue;
      // Otherwise, its options would still count as part of a group in use.
      for (const input of row.querySelectorAll("input")) input.removeAttribute("name");
      [...row.cells].forEach((cell, i) => (cell.style.width = `${widths[i]}px`));
      // Its grid depends on where it was, and on the rest of the table.
      Object.assign(row.style, grid, { top: `${top}px`, height: `${height}px` });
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
