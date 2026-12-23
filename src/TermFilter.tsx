interface Props {
  /** In months. null = no term is off. */
  value: number | null;
  onChange: (months: number | null) => void;
}

const TERMS = [1, 3, 6, 12];

/** Turns off what locks the money for too long. */
export function TermFilter({ value, onChange }: Props) {
  // An AI agent can set any other.
  const terms = value === null || TERMS.includes(value) ? TERMS : [...TERMS, value].sort((a, b) => a - b);
  return (
    <label className="term-filter">
      Desactivar los que bloquean el dinero
      <select
        value={value ?? ""}
        onChange={({ target }) => onChange(target.value === "" ? null : Number(target.value))}
      >
        <option value="">Ninguno</option>
        {terms.map((months) => (
          <option key={months} value={months}>
            {months} {months === 1 ? "mes" : "meses"} o más
          </option>
        ))}
      </select>
    </label>
  );
}
