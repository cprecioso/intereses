import { NumberInput } from "./NumberInput";

interface Props {
  id: string;
  label: string;
  inputMode?: "text" | "decimal";
  unit?: string;
  hint?: string;
  error?: string;
  value: string;
  readOnly?: boolean;
  onChange: (value: string) => void;
}

export function Field({ id, label, inputMode = "decimal", unit, hint, error, value, readOnly, onChange }: Props) {
  const props = {
    id,
    value,
    readOnly,
    "aria-invalid": error !== undefined,
    "aria-describedby": `${id}-note`,
  };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="field-input">
        {inputMode === "text" ? (
          <input {...props} type="text" autoComplete="off" onChange={(event) => onChange(event.target.value)} />
        ) : (
          <NumberInput {...props} onChange={onChange} />
        )}
        {unit && <span aria-hidden="true">{unit}</span>}
      </div>
      <p id={`${id}-note`} className={error ? "error" : "hint"}>
        {error ?? hint}
      </p>
    </div>
  );
}
