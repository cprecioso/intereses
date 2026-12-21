import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { formatNumber, type Parsed } from "./numbers";

interface Props<T extends number | null> {
  label: ReactNode;
  unit: string;
  value: T;
  /** What to multiply the value by to show it. */
  scale?: number;
  parse: (text: string) => Parsed<T>;
  onChange: (value: T) => void;
}

const format = (value: number | null, scale: number) => (value === null ? "" : formatNumber(value * scale));

/** Applies each valid value as it is typed. While the text is invalid, the last valid value stays. */
export function SettingField<T extends number | null>({ label, unit, value, scale = 1, parse, onChange }: Props<T>) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(() => format(value, scale));
  // A new error waits until the field loses the focus.
  const [showError, setShowError] = useState(true);
  const error = showError ? parse(text).error : undefined;
  const isUsed = value !== null && parse(format(value, scale)).error === undefined;

  // The value can also change from another tab.
  useEffect(() => {
    if (document.activeElement === input.current) return;
    setText(format(value, scale));
    setShowError(true);
  }, [value, scale]);

  return (
    <div className="setting">
      <label htmlFor={id}>{label}</label>
      <div className="setting-input">
        <input
          id={id}
          ref={input}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={text}
          aria-invalid={error !== undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => {
            setText(event.target.value);
            const parsed = parse(event.target.value);
            if (parsed.value !== undefined) onChange(parsed.value);
            if (parsed.value !== undefined || error === undefined) setShowError(false);
          }}
          onBlur={() => {
            const parsed = parse(text);
            setShowError(true);
            if (parsed.value !== undefined) setText(format(parsed.value, scale));
          }}
        />
        <span aria-hidden="true">{unit}</span>
      </div>
      {error && (
        <p id={`${id}-error`} className="error" role="alert">
          {error}.{isUsed && ` Se sigue usando ${format(value, scale)} ${unit}.`}
        </p>
      )}
    </div>
  );
}
