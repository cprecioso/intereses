import type { FeeForm, FormErrors } from "./accountForm";
import { Field } from "./Field";

interface Props {
  /** The start of the inputs' ids. */
  idPrefix: string;
  /** The field's name in `errors`. */
  name: string;
  value: FeeForm;
  errors: FormErrors;
  label?: string;
  hint?: string;
  onChange: (value: FeeForm) => void;
}

export function FeeFields({ idPrefix, name, value, errors, label = "Comisión", hint, onChange }: Props) {
  return (
    <div className="columns">
      <Field
        id={`${idPrefix}-${name}`}
        label={label}
        unit="€"
        hint={hint ?? "En blanco si no tiene"}
        value={value.amount}
        error={errors[name]}
        onChange={(amount) => onChange({ ...value, amount })}
      />
      <Field
        id={`${idPrefix}-${name}Periodicity`}
        label="Veces al año"
        hint="12 es cada mes; 1, cada año"
        value={value.periodicity}
        error={errors[`${name}Periodicity`]}
        onChange={(periodicity) => onChange({ ...value, periodicity })}
      />
    </div>
  );
}
