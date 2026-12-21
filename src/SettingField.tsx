import { useEffect, useId, useRef, useState } from "react";
import { formatNumber, type Parsed } from "./numbers";

interface Props<T extends number | null> {
  label: string;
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
  const [error, setError] = useState<string>();

  // The value can also change from another tab.
  useEffect(() => {
    if (document.activeElement === input.current) return;
    setText(format(value, scale));
    setError(undefined);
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
            if (parsed.value === undefined) return;
            setError(undefined);
            onChange(parsed.value);
          }}
          onBlur={() => {
            const parsed = parse(text);
            setError(parsed.error);
            if (parsed.value !== undefined) setText(format(parsed.value, scale));
          }}
        />
        <span aria-hidden="true">{unit}</span>
      </div>
      {error && (
        <p id={`${id}-error`} className="error" role="alert">
          {error}.{value !== null && ` Se sigue usando ${format(value, scale)} ${unit}.`}
        </p>
      )}
    </div>
  );
}
