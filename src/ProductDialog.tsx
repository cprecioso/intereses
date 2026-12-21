import { useId, useState, type FormEvent } from "react";
import { bothRates, type Product } from "./calc";
import { ConfirmDialog } from "./ConfirmDialog";
import { Modal } from "./Modal";
import { formatPercent, parsePercent } from "./numbers";
import {
  emptyForm,
  parseForm,
  parsePaymentsPerYear,
  toForm,
  type FormErrors,
  type FormValues,
  type ProductForm,
} from "./productForm";

interface Props {
  /** Leave out to add a new product. */
  product?: Product;
  /** Resolves to false if it couldn't be saved. */
  onSave: (values: FormValues) => Promise<boolean>;
  onDelete: (id: string) => void;
  onClose: () => void;
}

export function ProductDialog({ product, onSave, onDelete, onClose }: Props) {
  const id = useId();
  const [form, setForm] = useState(() => (product ? toForm(product) : emptyForm));
  const [submitted, setSubmitted] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const parsed = parseForm(form);
  const errors: FormErrors = submitted && "errors" in parsed ? parsed.errors : {};
  const set = (changes: Partial<ProductForm>) => setForm({ ...form, ...changes });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if ("values" in parsed) {
      setSaveFailed(!(await onSave(parsed.values)));
      return;
    }
    setSubmitted(true);
    const firstInvalid = Object.entries(parsed.errors).find(([, error]) => error)?.[0];
    document.getElementById(`${id}-${firstInvalid}`)?.focus();
  }

  const field = (key: "name" | "rate" | "paymentsPerYear" | "max" | "monthlyFee" | "yearlyFee") => ({
    id: `${id}-${key}`,
    value: form[key],
    error: errors[key],
    onChange: (value: string) => set({ [key]: value }),
  });

  return (
    <Modal titleId={`${id}-title`} onClose={onClose}>
      {(close) => (
        <>
          <h2 id={`${id}-title`}>{product ? "Editar producto" : "Añadir producto"}</h2>
          <form noValidate onSubmit={submit}>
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
            <div className="columns">
              <Field label={form.rateType} unit="%" hint={otherRate(form)} {...field("rate")} />
              <Field label="Pagos al año" hint="12 es cada mes; 365, cada día" {...field("paymentsPerYear")} />
            </div>
            <Field label="Máximo" unit="€" hint="En blanco si no tiene límite" {...field("max")} />
            <div className="columns">
              <Field label="Comisión mensual" unit="€" {...field("monthlyFee")} />
              <Field label="Comisión anual" unit="€" {...field("yearlyFee")} />
            </div>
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
            {saveFailed && (
              <p className="error" role="alert">
                No se ha podido guardar. Vuelve a intentarlo.
              </p>
            )}
            <div className="dialog-actions">
              {product && (
                <button type="button" className="danger-text" onClick={() => setConfirmingDelete(true)}>
                  Eliminar producto
                </button>
              )}
              <button type="button" onClick={close}>
                Cancelar
              </button>
              <button type="submit" className="primary">
                {product ? "Guardar cambios" : "Añadir producto"}
              </button>
            </div>
          </form>
          {product && confirmingDelete && (
            <ConfirmDialog
              title={`¿Eliminar ${product.name}?`}
              confirmLabel="Eliminar producto"
              onConfirm={() => onDelete(product.id)}
              onClose={() => setConfirmingDelete(false)}
            >
              Se quitará de la lista y no se puede deshacer.
            </ConfirmDialog>
          )}
        </>
      )}
    </Modal>
  );
}

/** The rate the user didn't type, once there is enough to compute it. */
function otherRate(form: ProductForm): string | undefined {
  const rate = parsePercent(form.rate).value;
  const paymentsPerYear = parsePaymentsPerYear(form.paymentsPerYear).value;
  if (rate === undefined || paymentsPerYear === undefined) return undefined;
  const { tae, tin } = bothRates({ rateType: form.rateType, rate, paymentsPerYear });
  return form.rateType === "TAE"
    ? `Equivale a un TIN del ${formatPercent(tin)}`
    : `Equivale a una TAE del ${formatPercent(tae)}`;
}

interface FieldProps {
  id: string;
  label: string;
  inputMode?: "text" | "decimal";
  unit?: string;
  hint?: string;
  error?: string;
  value: string;
  onChange: (value: string) => void;
}

function Field({ id, label, inputMode = "decimal", unit, hint, error, value, onChange }: FieldProps) {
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
