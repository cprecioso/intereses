import { useId, useState, type FormEvent } from "react";
import { parseProviderForm, toProviderForm, type FormErrors } from "./accountForm";
import { ConfirmDialog } from "./ConfirmDialog";
import { FeeFields } from "./FeeFields";
import { Field } from "./Field";
import { Modal } from "./Modal";
import type { Provider } from "./schemas";
import { SuggestProduct } from "./SuggestProduct";

interface Props {
  provider: Provider;
  onSave: (provider: Provider) => void;
  onDelete: (id: string) => void;
  /** Gets what is typed, or the saved provider if it isn't valid. */
  onEditJson: (provider: Provider) => void;
  onClose: () => void;
}

export function ProviderDialog({ provider, onSave, onDelete, onEditJson, onClose }: Props) {
  const id = useId();
  const [form, setForm] = useState(() => toProviderForm(provider));
  const [submitted, setSubmitted] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const parsed = parseProviderForm(form, provider);
  const errors: FormErrors = (submitted && parsed.errors) || {};
  const setPlan = (index: number, changes: Partial<(typeof form.plans)[number]>) =>
    setForm({ ...form, plans: form.plans.map((plan, i) => (i === index ? { ...plan, ...changes } : plan)) });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (parsed.values) {
      onSave(parsed.values);
      return;
    }
    setSubmitted(true);
    document.getElementById(`${id}-${Object.keys(parsed.errors)[0]}`)?.focus();
  }

  return (
    <Modal titleId={`${id}-title`} onClose={onClose}>
      {(close) => (
        <>
          <h2 id={`${id}-title`}>Editar {provider.name}</h2>
          <form noValidate onSubmit={submit}>
            <Field
              id={`${id}-name`}
              label="Nombre"
              inputMode="text"
              value={form.name}
              error={errors.name}
              onChange={(name) => setForm({ ...form, name })}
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
              Las cuentas se editan en la tabla. Para añadir o quitar planes o cuentas,{" "}
              <button type="button" className="link" onClick={() => onEditJson(parsed.values ?? provider)}>
                edita el JSON
              </button>
              .
            </p>
            <SuggestProduct productId={provider.id} />
            <div className="dialog-actions">
              <button type="button" className="danger-text" onClick={() => setConfirmingDelete(true)}>
                Eliminar producto
              </button>
              <button type="button" onClick={close}>
                Cancelar
              </button>
              <button type="submit" className="primary">
                Guardar cambios
              </button>
            </div>
          </form>
          {confirmingDelete && (
            <ConfirmDialog
              title={`¿Eliminar ${provider.name}?`}
              confirmLabel="Eliminar producto"
              onConfirm={() => onDelete(provider.id)}
              onClose={() => setConfirmingDelete(false)}
            >
              Se quitará de la lista, con todos sus planes, y no se puede deshacer.
            </ConfirmDialog>
          )}
        </>
      )}
    </Modal>
  );
}
