import { useId, useState, type FormEvent } from "react";
import {
  emptyAccountForm,
  parseAccountForm,
  parsePeriodicity,
  toAccountForm,
  type AccountForm,
  type AccountValues,
  type AmountForm,
  type FormErrors,
} from "./accountForm";
import { toTae, toTin } from "./calc";
import { ConfirmDialog } from "./ConfirmDialog";
import { FeeFields } from "./FeeFields";
import { Field } from "./Field";
import { Modal } from "./Modal";
import { getName } from "./names";
import { formatPercent, parsePercent } from "./numbers";
import { hasPlanChoice, type Account, type Plan, type Provider } from "./schemas";
import { SuggestProduct } from "./SuggestProduct";

interface Props {
  /** Leave out to add a new product. */
  account?: Account;
  /** Where the account is, if it isn't a product by itself. */
  parent?: { provider: Provider; plan: Plan };
  onSave: (values: AccountValues) => void;
  onDelete: (id: string) => void;
  /** Gets what is typed, if it's valid. */
  onEditJson: (values: AccountValues | undefined) => void;
  /** Gets the same. */
  onEditProvider: (values: AccountValues | undefined) => void;
  onClose: () => void;
}

export function AccountDialog({ account, parent, onSave, onDelete, onEditJson, onEditProvider, onClose }: Props) {
  const id = useId();
  const [form, setForm] = useState(() => (account ? toAccountForm(account, parent?.plan) : emptyAccountForm));
  const [submitted, setSubmitted] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const parsed = parseAccountForm(form);
  const errors: FormErrors = (submitted && parsed.errors) || {};
  const set = (changes: Partial<AccountForm>) => setForm({ ...form, ...changes });
  const setBracket = (index: number, changes: Partial<AccountForm["brackets"][number]>) =>
    set({ brackets: form.brackets.map((bracket, i) => (i === index ? { ...bracket, ...changes } : bracket)) });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (parsed.values) {
      onSave(parsed.values);
      return;
    }
    setSubmitted(true);
    document.getElementById(`${id}-${Object.keys(parsed.errors)[0]}`)?.focus();
  }

  const field = (key: "name" | "paymentPeriodicity") => ({
    id: `${id}-${key}`,
    value: form[key],
    error: errors[key],
    onChange: (value: string) => set({ [key]: value }),
  });

  const parameters = (parent?.provider ?? account)?.parameters ?? [];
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
    <Modal titleId={`${id}-title`} onClose={onClose}>
      {(close) => (
        <>
          <h2 id={`${id}-title`}>
            {account ? `Editar ${getName(parent?.provider ?? account, parent?.plan, account)}` : "Añadir producto"}
          </h2>
          {parent && hasPlanChoice(parent.provider) && <p className="hint">Con la opción «{parent.plan.name}»</p>}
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
            <Field
              label="Pagos de intereses al año"
              hint="12 es cada mes; 365, cada día"
              {...field("paymentPeriodicity")}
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
                <button type="button" className="link" onClick={() => onEditProvider(parsed.values)}>
                  edita {parent.provider.name}
                </button>
                .
              </p>
            ) : (
              <p className="hint">
                Para poner {account ? "tramos" : "planes o tramos"} con distinto interés,{" "}
                <button type="button" className="link" onClick={() => onEditJson(parsed.values)}>
                  {account ? "edita el JSON" : "escribe el JSON"}
                </button>
                .
              </p>
            )}
            {account && <SuggestProduct productId={parent?.provider.id ?? account.id} />}
            <div className="dialog-actions">
              {account && !parent && (
                <button type="button" className="danger-text" onClick={() => setConfirmingDelete(true)}>
                  Eliminar producto
                </button>
              )}
              <button type="button" onClick={close}>
                Cancelar
              </button>
              <button type="submit" className="primary">
                {account ? "Guardar cambios" : "Añadir producto"}
              </button>
            </div>
          </form>
          {account && confirmingDelete && (
            <ConfirmDialog
              title={`¿Eliminar ${account.name}?`}
              confirmLabel="Eliminar producto"
              onConfirm={() => onDelete(account.id)}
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
function otherRate({ rateType, paymentPeriodicity }: AccountForm, text: string): string | undefined {
  const rate = parsePercent(text).value;
  const periodicity = parsePeriodicity(paymentPeriodicity).value;
  if (rate === undefined || periodicity === undefined) return undefined;
  return rateType === "TAE"
    ? `Equivale a un TIN del ${formatPercent(toTin(rate, periodicity))}`
    : `Equivale a una TAE del ${formatPercent(toTae(rate, periodicity))}`;
}
