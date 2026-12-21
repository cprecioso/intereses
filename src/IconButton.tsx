import type { ComponentProps } from "react";

const ICONS = {
  edit: "M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19zM14 6.5l3.5 3.5",
  info: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 11v5.5M12 7.5v.01",
  on: "M12 3v9M6.5 6.5a8 8 0 1 0 11 0",
  off: "M12 3v5M17.5 6.5a8 8 0 0 1 1.8 8.7M16.8 18.4A8 8 0 0 1 6.5 6.5M4 4l16 16",
};

interface Props extends ComponentProps<"button"> {
  icon: keyof typeof ICONS;
  /** For screen readers, so it says which product it is for. */
  label: string;
  tooltip: string;
}

export function IconButton({ icon, label, tooltip, ...props }: Props) {
  return (
    <button type="button" className="icon" aria-label={label} data-tooltip={tooltip} {...props}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={ICONS[icon]} />
      </svg>
    </button>
  );
}
