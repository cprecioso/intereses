import { useId, useState, type FormEvent } from "react";
import { Modal } from "./Modal";
import { parseProductJson } from "./productJson";
import type { Product } from "./schemas";

const bracketsExample = `"interest": [
  { "from": 0, "interest": 0.02 },
  { "from": 5000, "interest": 0.01 }
]`;

const parameterExample = `"parameters": [{
  "kind": "amount",
  "id": "mi-maximo",
  "name": "Máximo"
}]`;

const referenceExample = `"max": { "parameter": "mi-maximo" }`;

interface Props {
  title: string;
  /** What to start from. */
  product: Product;
  otherProducts: Product[];
  onSave: (product: Product) => void;
  onClose: () => void;
}

export function JsonDialog({ title, product, otherProducts, onSave, onClose }: Props) {
  const id = useId();
  const [text, setText] = useState(() => JSON.stringify(product, null, 2));
  const [errors, setErrors] = useState<string[]>([]);
  /** With the schema, for the user to copy it, if the browser doesn't let the app do it. */
  const [copyResult, setCopyResult] = useState<{ message: string; schema?: string }>();

  async function copySchema() {
    // So that the same message is announced again.
    setCopyResult(undefined);
    const schema = import("./productJsonSchema").then(({ productJsonSchema }) => productJsonSchema);
    try {
      // Safari only allows it during the click, so it can't wait for the schema.
      const blob = schema.then((text) => new Blob([text], { type: "text/plain" }));
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]);
      setCopyResult({ message: "Copiado" });
    } catch {
      setCopyResult(
        await schema.then(
          (schema) => ({ message: "El navegador no permite copiarlo. Cópialo desde aquí:", schema }),
          () => ({ message: "No se ha podido cargar. Guarda los cambios y recarga la página" }),
        ),
      );
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseProductJson(text, otherProducts);
    if (parsed.product) onSave(parsed.product);
    else setErrors(parsed.errors);
  }

  return (
    <Modal titleId={`${id}-title`} onClose={onClose}>
      {(close) => (
        <>
          <h2 id={`${id}-title`}>{title}</h2>
          <form noValidate onSubmit={submit}>
            <label htmlFor={`${id}-text`}>JSON del producto</label>
            <textarea
              id={`${id}-text`}
              rows={18}
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              value={text}
              aria-invalid={errors.length > 0}
              aria-describedby={`${id}-help ${id}-errors`}
              onChange={(event) => setText(event.target.value)}
            />
            <ul id={`${id}-help`} className="hint">
              <li>
                Los intereses van en tanto por uno: <code>0.025</code> es un 2,5 %.
              </li>
              <li>
                En <code>rate</code>, <code>periodicity</code> es <code>1</code> si el interés es TAE. Si es TIN, es
                igual que <code>paymentPeriodicity</code>.
              </li>
              <li>
                Para poner tramos, cambia el número de <code>interest</code> por una lista que empiece en 0:
                <pre>{bracketsExample}</pre>
              </li>
              <li>
                Para escribir una cantidad en la tabla, añade un parámetro al producto:
                <pre>{parameterExample}</pre>
                Después, úsalo en <code>min</code>, en <code>max</code> o en el <code>from</code> de un tramo:
                <pre>{referenceExample}</pre>
              </li>
              <li>
                Cada <code>id</code> tiene que ser distinto, también de los de otros productos. Si cambias uno, la
                aplicación olvida lo que habías puesto en la tabla: si estaba desactivado, su cantidad o su plan.
              </li>
            </ul>
            <div className="copy-schema">
              <button type="button" className="link" onClick={copySchema}>
                Copiar JSON Schema
              </button>
              <span id={`${id}-copy-result`} role="status">
                {copyResult?.message}
              </span>
            </div>
            {copyResult?.schema !== undefined && (
              <textarea
                rows={6}
                readOnly
                autoFocus
                value={copyResult.schema}
                aria-labelledby={`${id}-copy-result`}
                onFocus={(event) => event.target.select()}
              />
            )}
            <div id={`${id}-errors`} role="alert">
              {errors.length > 0 && (
                <>
                  <p className="error">No se ha guardado. Corrige esto:</p>
                  <ul className="error">
                    {errors.map((error) => (
                      <li key={error}>{error}</li>
                    ))}
                  </ul>
                </>
              )}
            </div>
            <div className="dialog-actions">
              <button type="button" onClick={close}>
                Cancelar
              </button>
              <button type="submit" className="primary">
                Guardar
              </button>
            </div>
          </form>
        </>
      )}
    </Modal>
  );
}
