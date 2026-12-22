import { useState, type ComponentProps } from "react";
import { flushSync } from "react-dom";
import { formatNumber, parseNumber } from "./numbers";

interface Props extends Omit<ComponentProps<"input">, "value" | "onChange"> {
  value: string;
  onChange: (value: string) => void;
}

const removeDots = (text: string) => text.replace(/[.\s]/g, "");

/** Shows the thousands dots only while it doesn't have the focus. */
export function NumberInput({ value, onChange, onBlur, ...props }: Props) {
  /** The text while it has the focus. */
  const [draft, setDraft] = useState<string | null>(null);
  const number = parseNumber(value);

  function startEditing(input: HTMLInputElement) {
    if (document.activeElement !== input || parseNumber(input.value) === null) return;
    const { value: text, selectionStart, selectionEnd } = input;
    const [start, end] = [selectionStart, selectionEnd].map((i) => removeDots(text.slice(0, i ?? 0)).length);
    flushSync(() => setDraft(removeDots(text)));
    input.setSelectionRange(start, end);
  }

  return (
    <input
      {...props}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={draft ?? (number === null ? value : formatNumber(number))}
      // A click places the caret after this event.
      onFocus={({ currentTarget }) => requestAnimationFrame(() => startEditing(currentTarget))}
      onChange={(event) => {
        setDraft(event.target.value);
        onChange(event.target.value);
      }}
      onBlur={(event) => {
        setDraft(null);
        onBlur?.(event);
      }}
    />
  );
}
