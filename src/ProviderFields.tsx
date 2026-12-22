import type { FormErrors, ProviderForm } from "./accountForm";
import { FeeFields } from "./FeeFields";
import { Field } from "./Field";

interface Props {
  /** The start of the inputs' ids. */
  idPrefix: string;
  form: ProviderForm;
  errors: FormErrors;
  isNew: boolean;
  onChange: (form: ProviderForm) => void;
}

export function ProviderFields({ idPrefix: id, form, errors, isNew, onChange }: Props) {
  const setPlan = (index: number, changes: Partial<ProviderForm["plans"][number]>) =>
    onChange({ ...form, plans: form.plans.map((plan, i) => (i === index ? { ...plan, ...changes } : plan)) });

  return (
    <>
      <Field
        id={`${id}-name`}
        label="Nombre"
        inputMode="text"
        value={form.name}
        error={errors.name}
        onChange={(name) => onChange({ ...form, name })}
      />
      {form.plans.map((plan, i) => (
        <section key={plan.id} className="plan-fields" aria-label={`Plan ${i + 1}`}>
          <Field
            id={`${id}-name${i}`}
            label={`Plan ${i + 1}`}
            inputMode="text"
            value={plan.name}
            error={errors[`name${i}`]}
            onChange={(name) => setPlan(i, { name })}
          />
          <FeeFields
            idPrefix={id}
            name={`fee${i}`}
            value={plan.fee}
            errors={errors}
            onChange={(fee) => setPlan(i, { fee })}
          />
        </section>
      ))}
      <p className="hint">
        {isNew ? "Cuando lo guardes, sus cuentas se editarán en la tabla." : "Las cuentas se editan en la tabla."} Para
        añadir o quitar planes o cuentas, usa el JSON o la IA.
      </p>
    </>
  );
}
