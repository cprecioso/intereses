import { lazy, Suspense, useEffect, useRef, useState, type ComponentType } from "react";
import { getActiveAccounts, type Row } from "./calc";
import { ConfirmDialog } from "./ConfirmDialog";
import { Modal } from "./Modal";
import { formatEuros, parseOptionalEuros } from "./numbers";
import { applyParameters, getMissing } from "./parameters";
import type { ProductDialogProps } from "./ProductDialog";
import { ResultsTable } from "./ResultsTable";
import type { Product } from "./schemas";
import { SettingField } from "./SettingField";
import { TermFilter } from "./TermFilter";
import { initialListId, useStore, useWarning } from "./store";
import { isUngrouped } from "./toVersion5";
import { useSimulation } from "./useSimulation";
import { registerTools } from "./webmcp";

type Dialog =
  /** Without `id`, it's a new product. `onDone` gets what was saved, if anything. */
  | { kind: "product"; id?: string; accountId?: string; proposal?: Product; onDone?: (saved?: Product) => void }
  | { kind: "restore" }
  | null;

const WARNINGS = {
  unsaved:
    "Este navegador no permite guardar los datos. Puedes usar la aplicación, pero perderás los cambios al cerrar la página.",
  unreadable:
    "No se pueden leer tus datos guardados: están dañados o son de una versión más nueva de la aplicación. Siguen en el navegador, pero ahora ves la lista de la app y los cambios no se guardarán. Prueba a recargar la página. Si no se arregla, borra los datos del sitio para empezar de nuevo.",
};

const CHART_HEIGHT = 260;

const Staircase = lazy(() =>
  import("./Staircase").catch(() => ({
    default: () => <p style={{ height: CHART_HEIGHT }}>No se ha podido cargar el gráfico. Recarga la página.</p>,
  })),
);

interface DialogModule {
  ProductDialog: ComponentType<ProductDialogProps>;
}

const loadProductDialog = (): Promise<DialogModule> =>
  import("./ProductDialog").catch(() => ({ ProductDialog: FailedDialog }));

function LoadingDialog({ onClose }: ProductDialogProps) {
  return (
    <Modal titleId="loading" onClose={onClose}>
      {() => <p id="loading">Cargando…</p>}
    </Modal>
  );
}

function FailedDialog({ onClose }: ProductDialogProps) {
  return (
    <ConfirmDialog
      title="No se ha podido cargar"
      confirmLabel="Recargar la página"
      onConfirm={() => location.reload()}
      onClose={onClose}
    >
      Comprueba tu conexión y recarga la página para añadir o editar productos.
    </ConfirmDialog>
  );
}

const list = new Intl.ListFormat("es-ES");

export function App() {
  const { products, total, excluded, excludedTerm, parameters, initialListId: savedListId, ...actions } = useStore();
  const warning = useWarning();
  // Only when the page loads: later, a different id comes from a tab with a newer version of the app.
  const [wasOutdated] = useState(savedListId !== initialListId);

  const [dialog, setDialog] = useState<Dialog>(null);
  // In the state and not with `lazy`, which would wait 300 ms to show it even if it has already loaded.
  const [{ ProductDialog }, setDialogModule] = useState<DialogModule>({ ProductDialog: LoadingDialog });
  /** The button that opened the dialog. */
  const opener = useRef("add");
  const focusNext = useRef<string | null>(null);
  const used = applyParameters({ products, parameters, excluded, excludedTerm });
  const { simulation, lastSplit, answered, status } = useSimulation(used.products, total, used.excluded);
  // Until the first split arrives, its place stays empty.
  const waiting = total !== null && lastSplit === null;
  const canUseAny = getActiveAccounts(used.products, used.excluded).length > 0;
  const missing = products.flatMap((product) => {
    const names = getMissing(product, { parameters, excluded, excludedTerm }).map(({ name }) => `«${name}»`);
    return names.length > 0 ? [`${list.format(names)} de ${product.name}`] : [];
  });

  function prepareDialog() {
    void loadProductDialog().then(setDialogModule);
  }

  function closeAndFocus(elementId: string) {
    focusNext.current = elementId;
    setDialog(null);
  }

  function editRow({ id, product, account }: Row) {
    opener.current = `edit-${id}`;
    setDialog({ kind: "product", id: product.id, accountId: account?.id });
  }

  function saveProduct(product: Product, id?: string) {
    if (id === undefined) actions.addProduct(product);
    else actions.replaceProduct(id, product);
    closeAndFocus(id === undefined ? `edit-${getActiveAccounts([product], [])[0].account.id}` : opener.current);
  }

  function deleteProduct(id: string) {
    actions.deleteProduct(id);
    closeAndFocus("add");
  }

  function dismissInitialList() {
    actions.dismissInitialList();
    document.getElementById("add")?.focus();
  }

  function restoreProducts() {
    actions.restoreProducts();
    closeAndFocus("add");
  }

  useEffect(() => {
    if (focusNext.current === null) return;
    (document.getElementById(focusNext.current) ?? document.getElementById("add"))?.focus();
    focusNext.current = null;
  }, [dialog]);

  useEffect(() => {
    if (dialog?.kind === "product") void loadProductDialog().then(setDialogModule);
  }, [dialog]);

  // However it closes. After a save, this does nothing.
  useEffect(() => () => (dialog?.kind === "product" ? dialog.onDone?.() : undefined), [dialog]);

  useEffect(() => {
    const controller = new AbortController();
    void registerTools(
      (proposal, id) =>
        new Promise((onDone) => {
          opener.current = "add";
          setDialog({ kind: "product", id, proposal, onDone });
        }),
      controller.signal,
    );
    return () => controller.abort();
  }, []);

  return (
    <div className={waiting ? "waiting" : undefined}>
      <section className="overview" aria-label="Resumen">
        <SettingField
          label="Dinero total"
          unit="€"
          value={total}
          parse={parseOptionalEuros}
          onChange={actions.setTotal}
        />
        {total === null ? (
          <p className="empty">Escribe tu dinero total para ver el reparto.</p>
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
            <Suspense fallback={<div style={{ height: CHART_HEIGHT }} />}>
              <Staircase simulation={lastSplit} total={lastSplit?.total ?? total} height={CHART_HEIGHT} />
            </Suspense>
            {missing.length > 0 && (
              <p className="notice">
                Faltan datos en la tabla: {missing.join("; ")}. Sin ellos, las cuentas que los necesitan no reciben
                dinero.
              </p>
            )}
            {simulation.unallocated > 0 && (canUseAny || missing.length === 0) && (
              <p className="notice">
                {canUseAny
                  ? `Quedan ${formatEuros(simulation.unallocated)} sin repartir: ${
                      getActiveAccounts(used.products, used.excluded).some(
                        ({ account: { id, max } }) =>
                          max === null || (simulation.shares[id]?.allocated ?? 0) < Number(max),
                      )
                        ? "ningún producto activado te daría más interés neto con ese dinero"
                        : "los productos activados no admiten más"
                    }.`
                  : `No hay ningún producto activado. Activa alguno${excludedTerm === null ? "" : " o permite más plazos"} para repartir el dinero.`}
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
        {warning && (
          <p className="notice" role="alert">
            {WARNINGS[warning]}
          </p>
        )}
      </section>

      <section aria-labelledby="products-title">
        <div className="products-header">
          <h2 id="products-title">Productos</h2>
          <button type="button" onClick={() => setDialog({ kind: "restore" })}>
            Usar la lista de la app
          </button>
          <button
            type="button"
            id="add"
            className="primary"
            onPointerEnter={prepareDialog}
            onFocus={prepareDialog}
            onClick={() => {
              opener.current = "add";
              setDialog({ kind: "product" });
            }}
          >
            Añadir producto
          </button>
        </div>
        {wasOutdated && savedListId !== initialListId && (
          <div className="notice newer-list">
            <p role="status">
              La app tiene una lista más nueva, con productos e intereses actualizados.
              {products.some(({ id }) => isUngrouped(id) && !excluded.includes(id)) &&
                " La tuya suma productos que no se pueden combinar, como los planes de Revolut, y el resultado puede salir demasiado alto."}{" "}
              Usarla quita los productos que has añadido y tus cambios en los demás, y conserva los datos que has
              rellenado y lo que has desactivado.
            </p>
            <button type="button" onClick={() => setDialog({ kind: "restore" })}>
              Usar la lista de la app
            </button>
            <button type="button" onClick={dismissInitialList}>
              Descartar
            </button>
          </div>
        )}
        {products.length > 0 && <TermFilter value={excludedTerm} onChange={actions.setExcludedTerm} />}
        {products.length === 0 ? (
          <p className="notice">No hay productos. Añade uno o usa la lista de la app.</p>
        ) : (
          <ResultsTable
            simulation={simulation}
            showAmounts={total !== null}
            animated={answered}
            onNearEdit={prepareDialog}
            onEdit={editRow}
          />
        )}
        <p className="footnote">
          La lista está ordenada por TAE neta: con opciones, la de la elegida; con tramos, su media ponderada. Primero
          van los productos a los que les falta un dato para calcularla.
          {total !== null &&
            " El interés neto de cada fila es el de un año, antes de la comisión, que se descuenta abajo."}
        </p>
      </section>

      {dialog?.kind === "product" && (
        <ProductDialog
          // The rows have values instead of references. The dialog needs the saved product.
          saved={products.find(({ id }) => id === dialog.id)}
          accountId={dialog.accountId}
          proposal={dialog.proposal}
          otherProducts={products.filter(({ id }) => id !== dialog.id)}
          onSave={(product) => {
            saveProduct(product, dialog.id);
            dialog.onDone?.(product);
          }}
          onDelete={deleteProduct}
          onClose={() => closeAndFocus(opener.current)}
        />
      )}
      {dialog?.kind === "restore" && (
        <ConfirmDialog
          title="¿Usar la lista de la app?"
          confirmLabel="Usar la lista de la app"
          onConfirm={restoreProducts}
          onClose={() => setDialog(null)}
        >
          Reemplaza tu lista por los productos, intereses y condiciones que la app tiene ahora. Se perderán los
          productos que has añadido y los cambios que has hecho en los demás. El dinero total, los datos que has escrito
          en la tabla y lo que has desactivado, también por su plazo, no cambian.
        </ConfirmDialog>
      )}
    </div>
  );
}
