import { useEffect, useRef, useState } from "react";
import type { Product } from "./calc";
import { ConfirmDialog } from "./ConfirmDialog";
import { initialProducts } from "./initialProducts";
import { formatEuros, parseOptionalEuros, parsePercent } from "./numbers";
import { ProductDialog } from "./ProductDialog";
import type { FormValues } from "./productForm";
import { ResultsTable } from "./ResultsTable";
import { isInitialList, type Data } from "./savedData";
import { SettingField } from "./SettingField";
import { CHART_HEIGHT, Staircase } from "./Staircase";
import { useSimulation } from "./useSimulation";

type Dialog = { kind: "add" } | { kind: "edit"; product: Product } | { kind: "restore" } | null;

interface Props {
  data: Data;
  setData: (data: Data) => void;
  /** False if the browser doesn't let the app save: the changes last until the page is closed. */
  isPersistent: boolean;
}

export function App({ data, setData, isPersistent }: Props) {
  const { products, total, taxRate } = data;

  const [dialog, setDialog] = useState<Dialog>(null);
  const focusNext = useRef<string | null>(null);
  const { simulation, lastSplit, status } = useSimulation(products, total, taxRate);
  // Until the first split arrives, its place stays empty.
  const waiting = total !== null && lastSplit === null;

  function save(changes: Partial<Data>) {
    requestPersistence();
    setData({ ...data, ...changes });
  }

  function updateProduct(id: string, changes: Partial<Product>) {
    save({ products: products.map((product) => (product.id === id ? { ...product, ...changes } : product)) });
  }

  function saveProduct(values: FormValues) {
    const id = dialog?.kind === "edit" ? dialog.product.id : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    if (dialog?.kind === "edit") updateProduct(id, values);
    else save({ products: [...products, { ...values, id, active: true }] });
    closeAndFocus(`edit-${id}`);
  }

  function deleteProduct(id: string) {
    save({ products: products.filter((product) => product.id !== id) });
    closeAndFocus("add");
  }

  function restoreProducts() {
    save({ products: initialProducts });
    closeAndFocus("add");
  }

  function closeAndFocus(elementId: string) {
    focusNext.current = elementId;
    setDialog(null);
  }

  useEffect(() => {
    if (focusNext.current === null) return;
    document.getElementById(focusNext.current)?.focus();
    focusNext.current = null;
  }, [dialog]);

  return (
    <main className={waiting ? "waiting" : undefined}>
      <h1>Intereses</h1>

      <section className="overview" aria-label="Resumen">
        <div className="settings">
          <SettingField
            label="Dinero total"
            unit="€"
            value={total}
            parse={parseOptionalEuros}
            onChange={(value) => save({ total: value })}
          />
          <SettingField
            label="Impuestos"
            unit="%"
            value={taxRate}
            scale={100}
            parse={parsePercent}
            onChange={(value) => save({ taxRate: value })}
          />
        </div>
        {total === null ? (
          <p className="empty">Escribe tu dinero total para ver cómo repartirlo y cuánto ganarías al año.</p>
        ) : (
          <>
            <dl className="totals">
              <div className="total-interest">
                <dt>Interés neto al año</dt>
                <dd>{formatEuros(simulation.interest)}</dd>
              </div>
              <div>
                <dt>Repartido</dt>
                <dd>{formatEuros(simulation.allocated)}</dd>
              </div>
              <div>
                <dt>Sin repartir</dt>
                <dd>{formatEuros(simulation.unallocated)}</dd>
              </div>
            </dl>
            {lastSplit === null ? (
              <div style={{ height: CHART_HEIGHT }} />
            ) : (
              <Staircase simulation={lastSplit} total={lastSplit.total ?? total} />
            )}
            {simulation.unallocated > 0 && (
              <p className="notice">
                {products.some((p) => p.active)
                  ? `Quedan ${formatEuros(simulation.unallocated)} sin repartir: ${
                      simulation.results.some((r) => r.skipped)
                        ? "ningún producto activado te daría más interés neto con ese dinero"
                        : "los productos activados no admiten más"
                    }.`
                  : "No hay ningún producto activado. Activa alguno para repartir el dinero."}
              </p>
            )}
            {!simulation.optimal && (
              <p className="notice">
                No se ha podido comprobar que este sea el mejor reparto: puede que exista uno mejor.
              </p>
            )}
            {status === "slow" && (
              <p className="notice" role="status">
                Buscando el mejor reparto. Hay muchas combinaciones de comisiones parecidas, así que puede tardar.
                {!waiting && " Mientras tanto, ves el reparto anterior."}
              </p>
            )}
            {status === "failed" && (
              <p className="notice" role="alert">
                No se ha podido calcular el reparto. Recarga la página para volver a intentarlo.
              </p>
            )}
          </>
        )}
        {!isPersistent && (
          <p className="notice" role="alert">
            Este navegador no permite guardar los datos. Puedes usar la aplicación, pero perderás los cambios al cerrar
            la página.
          </p>
        )}
      </section>

      <section aria-labelledby="products-title">
        <div className="products-header">
          <h2 id="products-title">Productos</h2>
          <button type="button" disabled={isInitialList(products)} onClick={() => setDialog({ kind: "restore" })}>
            Restaurar lista inicial
          </button>
          <button type="button" id="add" className="primary" onClick={() => setDialog({ kind: "add" })}>
            Añadir producto
          </button>
        </div>
        {products.length === 0 ? (
          <p className="notice">No hay productos. Añade uno o restaura la lista inicial.</p>
        ) : (
          <ResultsTable
            simulation={simulation}
            showAmounts={total !== null}
            onToggle={(product) => updateProduct(product.id, { active: !product.active })}
            onEdit={(product) => setDialog({ kind: "edit", product })}
          />
        )}
        <p className="footnote">
          Los productos se ordenan por su TAE tras impuestos, que no descuenta la comisión.
          {total !== null &&
            " El interés neto sí la descuenta: se paga entera si el producto recibe dinero, y nada si no. El dinero se reparte entre los productos activados de la forma que da más interés neto en total."}
        </p>
      </section>

      {(dialog?.kind === "add" || dialog?.kind === "edit") && (
        <ProductDialog
          product={dialog.kind === "edit" ? dialog.product : undefined}
          onSave={saveProduct}
          onDelete={deleteProduct}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "restore" && (
        <ConfirmDialog
          title="¿Restaurar la lista inicial?"
          confirmLabel="Restaurar lista"
          onConfirm={restoreProducts}
          onClose={() => setDialog(null)}
        >
          Se perderán los productos que has añadido y los cambios que has hecho en la lista. El dinero total y los
          impuestos no cambian.
        </ConfirmDialog>
      )}
    </main>
  );
}

let persistenceRequested = false;

/**
 * Asks the browser not to evict the data when it runs out of space. Waits for the
 * first change, because Firefox asks the user. Everything works the same if denied.
 */
function requestPersistence() {
  if (persistenceRequested) return;
  persistenceRequested = true;
  navigator.storage?.persist?.().catch(() => undefined);
}
