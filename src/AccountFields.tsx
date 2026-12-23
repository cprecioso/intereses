import { parsePeriodicity, type AccountForm, type AmountForm, type FormErrors } from "./accountForm";
import { toTae, toTin } from "./calc";
import { FeeFields } from "./FeeFields";
import { Field } from "./Field";
import { formatPercent, parsePercent } from "./numbers";
import type { Plan, Provider } from "./schemas";

interface Props {
  /** The start of the inputs' ids. */
  idPrefix: string;
  form: AccountForm;
  errors: FormErrors;
  /** Where the account is, if it isn't a product by itself. */
  parent?: { provider: Provider; plan: Plan };
  isNew: boolean;
  onChange: (form: AccountForm) => void;
  onEditProvider: () => void;
}

export function AccountFields({ idPrefix: id, form, errors, parent, isNew, onChange, onEditProvider }: Props) {
  const set = (changes: Partial<AccountForm>) => onChange({ ...form, ...changes });
  const setBracket = (index: number, changes: Partial<AccountForm["brackets"][number]>) =>
    set({ brackets: form.brackets.map((bracket, i) => (i === index ? { ...bracket, ...changes } : bracket)) });

  const field = (key: "name" | "paymentPeriodicity" | "termMonths") => ({
    id: `${id}-${key}`,
    value: form[key],
    error: errors[key],
    onChange: (value: string) => set({ [key]: value }),
  });

  const parameters = (parent ? parent.provider : form).parameters ?? [];
  const amountField = (key: string, amount: AmountForm, hint: string, onChange: (value: string) => void) => ({
    id: `${id}-${key}`,
    error: errors[key],
    onChange,
    ...(typeof amount === "string"
      ? { value: amount, unit: "€", hint }
      : {
          value: "En la tabla",
          readOnly: true,
          hint: `Usa el parámetro «${parameters.find(({ id }) => id === amount.parameter)?.name}»`,
        }),
  });

  return (
    <>
      <Field label="Nombre" inputMode="text" {...field("name")} />
      <fieldset>
        <legend>Tipo de interés que conoces</legend>
        {(["TAE", "TIN"] as const).map((rateType) => (
          <label key={rateType} className="radio">
            <input
              type="radio"
              name="rateType"
              checked={form.rateType === rateType}
              onChange={() => set({ rateType })}
            />
            {rateType}
          </label>
        ))}
      </fieldset>
      {form.brackets.map(({ from, rate }, i) => (
        <div key={i} className={form.brackets.length > 1 ? "columns" : undefined}>
          {form.brackets.length > 1 && (
            <Field
              label={`Tramo ${i + 1}, desde`}
              readOnly={i === 0}
              {...amountField(`from${i}`, from, "", (from) => setBracket(i, { from }))}
            />
          )}
          <Field
            id={`${id}-rate${i}`}
            label={form.rateType}
            unit="%"
            hint={otherRate(form, rate)}
            value={rate}
            error={errors[`rate${i}`]}
            onChange={(rate) => setBracket(i, { rate })}
          />
        </div>
      ))}
      <Field label="Pagos de intereses al año" hint="12 es cada mes; 365, cada día" {...field("paymentPeriodicity")} />
      <Field
        label="Plazo que bloquea el dinero"
        unit="meses"
        hint="En blanco si puedes sacarlo cuando quieras"
        {...field("termMonths")}
      />
      <div className="columns">
        <Field label="Mínimo" {...amountField("min", form.min, "En blanco si no tiene", (min) => set({ min }))} />
        <Field
          label="Máximo"
          {...amountField("max", form.max, "En blanco si no tiene límite", (max) => set({ max }))}
        />
      </div>
      {form.planFee && (
        <FeeFields
          idPrefix={id}
          name="planFee"
          value={form.planFee}
          errors={errors}
          label="Comisión del plan"
          hint="La comparten sus cuentas y se paga una vez. Si la cambias, cambia para todo el plan"
          onChange={(planFee) => set({ planFee })}
        />
      )}
      <FeeFields
        idPrefix={id}
        name="fee"
        value={form.fee}
        errors={errors}
        label={form.planFee && "Comisión propia"}
        hint={
          form.planFee
            ? "Solo de esta cuenta, aparte de la del plan. En blanco si no tiene"
            : parent && `Aparte de la del plan, que se cambia al editar ${parent.provider.name}`
        }
        onChange={(fee) => set({ fee })}
      />
      <fieldset>
        <legend>Cuándo se pagan los impuestos</legend>
        <label className="radio">
          <input
            type="radio"
            name="taxTiming"
            checked={form.taxTiming === "year"}
            onChange={() => set({ taxTiming: "year" })}
          />
          Una vez al año
        </label>
        <label className="radio">
          <input
            type="radio"
            name="taxTiming"
            checked={form.taxTiming === "payment"}
            onChange={() => set({ taxTiming: "payment" })}
          />
          En cada pago de intereses
        </label>
      </fieldset>
      {parent ? (
        <p className="hint">
          Para cambiar sus planes y comisiones, o para eliminarlo entero,{" "}
          <button type="button" className="link" onClick={onEditProvider}>
            edita {parent.provider.name}
          </button>
          .
        </p>
      ) : (
        <p className="hint">
          Para poner {isNew ? "planes o tramos" : "tramos"} con distinto interés, usa el JSON o la IA.
        </p>
      )}
    </>
  );
}

/** The rate the user didn't type, once there is enough to compute it. */
function otherRate({ rateType, paymentPeriodicity }: AccountForm, text: string): string | undefined {
  const rate = parsePercent(text).value;
  const periodicity = parsePeriodicity(paymentPeriodicity).value;
  if (rate === undefined || periodicity === undefined) return undefined;
  return rateType === "TAE"
    ? `Equivale a un TIN del ${formatPercent(toTin(rate, periodicity))}`
    : `Equivale a una TAE del ${formatPercent(toTae(rate, periodicity))}`;
}
