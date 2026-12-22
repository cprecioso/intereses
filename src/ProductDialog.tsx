import { lazy, Suspense, useId, useState, type FormEvent } from "react";
import { AccountFields } from "./AccountFields";
import { createEmptyForm, fitsInForm, parseProductForm, toProductForm } from "./accountForm";
import { getAccounts } from "./accounts";
import { ConfirmDialog } from "./ConfirmDialog";
import { JsonTab } from "./JsonTab";
import { Modal } from "./Modal";
import { getName } from "./names";
import { createProviderExample, extractJson, parseProductJson, toJson } from "./productJson";
import { ProviderFields } from "./ProviderFields";
import type { Product } from "./schemas";
import { SuggestProduct } from "./SuggestProduct";

const AiTab = lazy(() =>
  import("./AiTab").catch(() => ({
    default: () => <p className="error">No se ha podido cargar. Guarda los cambios y recarga la página.</p>,
  })),
);

const MODES = { form: "Formulario", json: "JSON", ai: "IA" };
type Mode = keyof typeof MODES;

const PROBLEMS = {
  save: "No se ha guardado. Corrige esto:",
  form: "Para verlo en el formulario, corrige esto:",
  answer: "La respuesta de la IA tiene errores. Corrígelos aquí o pídeselo a la IA:",
  fit: "El formulario no puede mostrar este producto sin cambiar algún dato, como los decimales.",
};

export interface ProductDialogProps {
  /** Leave out to add a new product. */
  saved?: Product;
  /** The one to edit in the form, if it's in a provider. */
  accountId?: string;
  /** What to review, instead of the saved one. */
  proposal?: Product;
  otherProducts: Product[];
  onSave: (product: Product) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

export function ProductDialog({
  saved,
  accountId,
  proposal,
  otherProducts,
  onSave,
  onDelete,
  onClose,
}: ProductDialogProps) {
  const id = useId();
  const initial = proposal ?? saved;
  const [initialForm] = useState(() => (initial ? toProductForm(initial, accountId) : createEmptyForm()));
  const [form, setForm] = useState(initialForm);
  const [submitted, setSubmitted] = useState(false);
  const [text, setText] = useState(() => (initial ? toJson(initial) : ""));
  /** The JSON of what the form has. While it doesn't change, the form doesn't either. */
  const [formText, setFormText] = useState<string>();
  const [mode, setMode] = useState<Mode>(() =>
    proposal || (saved && !fitsInForm(saved, accountId)) ? "json" : "form",
  );
  const [problem, setProblem] = useState<keyof typeof PROBLEMS>();
  const [request, setRequest] = useState("");
  const [answer, setAnswer] = useState("");
  const [answerError, setAnswerError] = useState<string>();
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const parsedForm = parseProductForm(form);
  const formErrors = (submitted && parsedForm.errors) || {};
  const jsonErrors = (problem && parseProductJson(text, otherProducts).errors) ?? [];
  const account = saved && getAccounts(saved).find(({ account }) => account.id === accountId);
  const isAccountOfPlan = mode === "form" && form.kind === "account" && form.parent !== undefined;

  function showJson(problem?: "form" | "fit" | "answer") {
    setProblem(problem);
    setMode("json");
    document.getElementById(`${id}-mode-json`)?.focus();
  }

  function changeMode(next: Mode) {
    if (mode === "form") {
      const isUntouched = !initial && form === initialForm;
      const json = toJson(isUntouched ? createProviderExample() : parsedForm.values);
      setText(json);
      setFormText(json);
    } else if (next === "form" && text !== formText) {
      const { product } = parseProductJson(text, otherProducts);
      if (!product) return showJson("form");
      if (!fitsInForm(product, accountId)) return showJson("fit");
      setForm(toProductForm(product, accountId));
      setSubmitted(false);
    }
    setProblem(undefined);
    setMode(next);
  }

  function showFormErrors() {
    setSubmitted(true);
    document.getElementById(`${id}-${Object.keys(parsedForm.errors ?? {})[0]}`)?.focus();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode === "form") {
      if (parsedForm.errors) showFormErrors();
      else onSave(parsedForm.values);
    } else if (mode === "json") {
      const { product } = parseProductJson(text, otherProducts);
      if (product) onSave(product);
      else setProblem("save");
    } else {
      const json = extractJson(answer);
      setAnswerError(json === undefined ? "Aquí no hay ningún JSON. Pega la respuesta entera de la IA" : undefined);
      if (json === undefined) return document.getElementById(`${id}-answer`)?.focus();
      setText(json);
      showJson("answer");
    }
  }

  return (
    <Modal titleId={`${id}-title`} onClose={onClose}>
      {(close) => (
        <>
          <h2 id={`${id}-title`}>
            {!saved
              ? "Añadir producto"
              : `Editar ${isAccountOfPlan && account ? getName(account.parent?.provider ?? saved, account.parent?.plan, account.account) : saved.name}`}
          </h2>
          <fieldset className="modes">
            <legend className="visually-hidden">Cómo editarlo</legend>
            {(Object.keys(MODES) as Mode[]).map((key) => (
              <label key={key}>
                <input
                  id={`${id}-mode-${key}`}
                  className="visually-hidden"
                  type="radio"
                  name={`${id}-mode`}
                  checked={mode === key}
                  onChange={() => changeMode(key)}
                />
                {MODES[key]}
              </label>
            ))}
          </fieldset>
          <form noValidate onSubmit={submit}>
            {mode === "form" && form.kind === "account" && (
              <AccountFields
                idPrefix={id}
                form={form.fields}
                errors={formErrors}
                parent={form.parent}
                isNew={!saved}
                onChange={(fields) => setForm({ ...form, fields })}
                onEditProvider={() => {
                  if (parsedForm.errors) showFormErrors();
                  else setForm(toProductForm(parsedForm.values));
                }}
              />
            )}
            {mode === "form" && form.kind === "provider" && (
              <ProviderFields
                idPrefix={id}
                form={form.fields}
                errors={formErrors}
                isNew={!saved}
                onChange={(fields) => setForm({ ...form, fields })}
              />
            )}
            {mode === "json" && (
              <JsonTab
                id={id}
                text={text}
                otherProducts={otherProducts}
                problem={problem && (problem === "fit" || jsonErrors.length > 0) ? PROBLEMS[problem] : undefined}
                errors={jsonErrors.map(({ message }) => message)}
                onChange={(text) => {
                  setText(text);
                  setProblem((problem) => (problem === "fit" ? undefined : problem));
                }}
              />
            )}
            {mode === "ai" && (
              <Suspense fallback={<p className="hint">Cargando…</p>}>
                <AiTab
                  id={id}
                  current={initial || form !== initialForm || text !== formText ? text : undefined}
                  request={request}
                  onRequestChange={setRequest}
                  answer={answer}
                  answerError={answerError}
                  onAnswerChange={setAnswer}
                />
              </Suspense>
            )}
            {saved && <SuggestProduct productId={saved.id} />}
            <div className="dialog-actions">
              {saved && !isAccountOfPlan && (
                <button type="button" className="danger-text" onClick={() => setConfirmingDelete(true)}>
                  Eliminar producto
                </button>
              )}
              <button type="button" onClick={close}>
                Cancelar
              </button>
              {/* Another button in the AI tab, so that a second click on it doesn't save. */}
              <button key={mode} type="submit" className="primary">
                {mode === "ai" ? "Revisar respuesta" : saved ? "Guardar cambios" : "Añadir producto"}
              </button>
            </div>
          </form>
          {saved && confirmingDelete && (
            <ConfirmDialog
              title={`¿Eliminar ${saved.name}?`}
              confirmLabel="Eliminar producto"
              onConfirm={() => onDelete(saved.id)}
              onClose={() => setConfirmingDelete(false)}
            >
              Se quitará de la lista{saved.kind === "provider" && ", con todos sus planes,"} y no se puede deshacer.
            </ConfirmDialog>
          )}
        </>
      )}
    </Modal>
  );
}
