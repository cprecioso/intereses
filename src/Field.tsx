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
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="field-input">
        <input
          id={id}
          type="text"
          inputMode={inputMode}
          autoComplete="off"
          value={value}
          readOnly={readOnly}
          aria-invalid={error !== undefined}
          aria-describedby={`${id}-note`}
          onChange={(event) => onChange(event.target.value)}
        />
        {unit && <span aria-hidden="true">{unit}</span>}
      </div>
      <p id={`${id}-note`} className={error ? "error" : "hint"}>
        {error ?? hint}
      </p>
    </div>
  );
}
