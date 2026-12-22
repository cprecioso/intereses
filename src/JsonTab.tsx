import { lazy, Suspense } from "react";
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

export interface JsonEditorProps {
  labelId: string;
  /** The ids of its help and errors. */
  describedBy: string;
  text: string;
  otherProducts: Product[];
  onChange: (text: string) => void;
}

const JsonEditor = lazy(() => import("./JsonEditor").catch(() => ({ default: PlainEditor })));

/** If the other one can't be loaded. */
function PlainEditor({ labelId, describedBy, text, onChange }: JsonEditorProps) {
  return (
    <textarea
      rows={18}
      spellCheck={false}
      autoCapitalize="off"
      autoComplete="off"
      value={text}
      aria-labelledby={labelId}
      aria-describedby={describedBy}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

interface Props {
  id: string;
  text: string;
  otherProducts: Product[];
  /** What to say before the errors. Without it, only the editor shows them. */
  problem?: string;
  errors: string[];
  onChange: (text: string) => void;
}

export function JsonTab({ id, text, otherProducts, problem, errors, onChange }: Props) {
  return (
    <>
      <div>
        <p id={`${id}-label`} className="editor-label">
          JSON del producto
        </p>
        <Suspense fallback={<p className="editor-loading hint">Cargando el editor…</p>}>
          <JsonEditor
            labelId={`${id}-label`}
            describedBy={`${id}-help ${id}-errors`}
            text={text}
            otherProducts={otherProducts}
            onChange={onChange}
          />
        </Suspense>
      </div>
      <div id={`${id}-errors`} role="alert">
        {problem && (
          <>
            <p className="error">{problem}</p>
            <ul className="error">
              {errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          </>
        )}
      </div>
      <ul id={`${id}-help`} className="hint">
        <li>
          Los intereses van en tanto por uno: <code>0.025</code> es un 2,5 %.
        </li>
        <li>
          En <code>rate</code>, <code>periodicity</code> es <code>1</code> si el interés es TAE. Si es TIN, es igual que{" "}
          <code>paymentPeriodicity</code>.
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
          Cada <code>id</code> tiene que ser distinto, también de los de otros productos. Si cambias uno, la aplicación
          olvida lo que habías puesto en la tabla: si estaba desactivado, su cantidad o su plan.
        </li>
      </ul>
    </>
  );
}
