import { useLiveQuery } from "@tanstack/react-db";
import { useEffect, useMemo, useRef, useState } from "react";
import { simulate, type Product } from "./calc";
import { ConfirmDialog } from "./ConfirmDialog";
import { initialProducts } from "./initialProducts";
import { formatEuros, parseOptionalEuros, parsePercent } from "./numbers";
import { ProductDialog } from "./ProductDialog";
import type { FormValues } from "./productForm";
import { ResultsTable } from "./ResultsTable";
import { SettingField } from "./SettingField";
import { Staircase } from "./Staircase";
import { isInitialList, SETTINGS_ID, withPositions, type Settings, type Store } from "./store";

type Dialog = { kind: "add" } | { kind: "edit"; product: Product } | { kind: "restore" } | null;

export function App({ store }: { store: Store }) {
  // Only our own fields. The store also adds `$synced` and others, which would change `products` again after
  // each save and cut the chart's transition short.
  const { data: products } = useLiveQuery((q) =>
    q
      .from({ product: store.products })
      .orderBy(({ product }) => product.position)
      .select(({ product }) => ({
        id: product.id,
        name: product.name,
        active: product.active,
        rateType: product.rateType,
        rate: product.rate,
        paymentsPerYear: product.paymentsPerYear,
        max: product.max,
        monthlyFee: product.monthlyFee,
        yearlyFee: product.yearlyFee,
        taxTiming: product.taxTiming,
        position: product.position,
      })),
  );
  const { data: settings } = useLiveQuery((q) => q.from({ settings: store.settings }).findOne());
  const { total, taxRate } = settings!;

  const [saveFailed, setSaveFailed] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const focusNext = useRef<string | null>(null);
  const simulation = useMemo(() => simulate(products, total, taxRate), [products, total, taxRate]);

  /** Changes show at once. If they can't be stored, the collection undoes them. */
  async function save(write: () => Promise<unknown>): Promise<boolean> {
    requestPersistence();
    let saved = true;
    try {
      await write();
    } catch (error) {
      console.error(error);
      saved = false;
    }
    setSaveFailed(!saved);
    return saved;
  }

  function saveSettings(changes: Partial<Settings>) {
    return save(() =>
      store.settings.update(SETTINGS_ID, (draft) => void Object.assign(draft, changes)).when("settled"),
    );
  }

  function toggle(id: string) {
    return save(() => store.products.update(id, (draft) => void (draft.active = !draft.active)).when("settled"));
  }

  async function saveProduct(values: FormValues): Promise<boolean> {
    const id = dialog?.kind === "edit" ? dialog.product.id : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const saved = await save(() =>
      (dialog?.kind === "edit"
        ? store.products.update(id, (draft) => void Object.assign(draft, values))
        : store.products.insert({ ...values, id, active: true, position: (products.at(-1)?.position ?? -1) + 1 })
      ).when("settled"),
    );
    if (saved) closeAndFocus(`edit-${id}`);
    return saved;
  }

  async function deleteProduct(id: string) {
    await save(() => store.products.delete(id).when("settled"));
    closeAndFocus("add");
  }

  async function restoreProducts() {
    await save(() => store.products.utils.importData(withPositions(initialProducts)));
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
    <main>
      <h1>Intereses</h1>

      <section className="overview" aria-label="Resumen">
        <div className="settings">
          <SettingField
            label="Dinero total"
            unit="€"
            value={total}
            parse={parseOptionalEuros}
            onChange={(value) => saveSettings({ total: value })}
          />
          <SettingField
            label="Impuestos"
            unit="%"
            value={taxRate}
            scale={100}
            parse={parsePercent}
            onChange={(value) => saveSettings({ taxRate: value })}
          />
        </div>
        {total === null ? (
          <p className="empty">
            Escribe tu dinero total para ver cómo repartirlo y cuánto ganarías al año. De momento, los productos se
            ordenan como si llenaras cada uno hasta su máximo.
          </p>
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
            <Staircase simulation={simulation} total={total} />
            {simulation.unallocated > 0 && (
              <p className="notice">
                {products.some((p) => p.active)
                  ? `Quedan ${formatEuros(simulation.unallocated)} sin repartir: los productos activados no admiten más.`
                  : "No hay ningún producto activado. Activa alguno para repartir el dinero."}
              </p>
            )}
          </>
        )}
        {saveFailed && (
          <p className="notice" role="alert">
            El último cambio no se ha podido guardar y se ha deshecho. Vuelve a intentarlo o recarga la página.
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
            onToggle={toggle}
            onEdit={(product) => setDialog({ kind: "edit", product })}
          />
        )}
        <p className="footnote">
          La TAE final es lo que rinde un producto en un año, después de impuestos y comisiones,{" "}
          {total === null ? "si lo llenas hasta su máximo" : "con todo el dinero tuyo que admite"}. El dinero se reparte
          de mayor a menor TAE final entre los productos activados.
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
