import { useEffect, useRef, useState } from "react";
import { AccountDialog } from "./AccountDialog";
import type { AccountValues } from "./accountForm";
import { getActiveAccounts, type Row } from "./calc";
import { ConfirmDialog } from "./ConfirmDialog";
import { JsonDialog } from "./JsonDialog";
import { formatEuros, parseOptionalEuros } from "./numbers";
import { applyParameters, getMissing } from "./parameters";
import { createProviderExample, newId } from "./productJson";
import { ProviderDialog } from "./ProviderDialog";
import { ResultsTable } from "./ResultsTable";
import { getAccounts, replaceAccount, type Account, type Plan, type Product, type Provider } from "./schemas";
import { SettingField } from "./SettingField";
import { CHART_HEIGHT, Staircase } from "./Staircase";
import { initialListId, useStore, useWarning } from "./store";
import { isUngrouped } from "./toVersion5";
import { useSimulation } from "./useSimulation";
import { registerTools } from "./webmcp";

type Dialog =
  | { kind: "account"; account?: Account; parent?: { provider: Provider; plan: Plan } }
  | { kind: "provider"; provider: Provider }
  /** Without `id`, it's a new product. `onDone` gets what was saved, if anything. */
  | { kind: "json"; id?: string; product: Product; onDone?: (saved?: Product) => void }
  | { kind: "restore" }
  | null;

const WARNINGS = {
  unsaved:
    "Este navegador no permite guardar los datos. Puedes usar la aplicación, pero perderás los cambios al cerrar la página.",
  unreadable:
    "No se pueden leer tus datos guardados: están dañados o son de una versión más nueva de la aplicación. Siguen en el navegador, pero ahora ves la lista inicial y los cambios no se guardarán. Prueba a recargar la página. Si no se arregla, borra los datos del sitio para empezar de nuevo.",
};

const list = new Intl.ListFormat("es-ES");

export function App() {
  const { products, total, excluded, parameters, initialListId: savedListId, ...actions } = useStore();
  const warning = useWarning();
  // Only when the page loads: later, a different id comes from a tab with a newer version of the app.
  const [wasOutdated] = useState(savedListId !== initialListId);

  const [dialog, setDialog] = useState<Dialog>(null);
  /** The button that opened the first dialog, because one can open another. */
  const opener = useRef("add");
  const focusNext = useRef<string | null>(null);
  const used = applyParameters({ products, parameters, excluded });
  const { simulation, lastSplit, answered, status } = useSimulation(used.products, total, used.excluded);
  // Until the first split arrives, its place stays empty.
  const waiting = total !== null && lastSplit === null;
  const canUseAny = getActiveAccounts(used.products, used.excluded).length > 0;
  const missing = products.flatMap((product) => {
    const names = getMissing(product, { parameters, excluded }).map(({ name }) => `«${name}»`);
    return names.length > 0 ? [`${list.format(names)} de ${product.name}`] : [];
  });

  function closeAndFocus(elementId: string) {
    focusNext.current = elementId;
    setDialog(null);
  }

  // The products in the table have values instead of references. The dialogs need the saved ones.
  function editRow({ id, product, account }: Row) {
    opener.current = `edit-${id}`;
    const saved = products.flatMap(getAccounts).find((saved) => saved.account.id === account?.id);
    const provider = products.find(({ id }) => id === product.id);
    if (saved) setDialog({ kind: "account", ...saved });
    else if (provider?.kind === "provider") setDialog({ kind: "provider", provider });
  }

  function saveAccount({ account, planFee }: AccountValues) {
    const id = (dialog?.kind === "account" && dialog.account?.id) || newId();
    const isNew = dialog?.kind !== "account" || !dialog.account;
    if (isNew) actions.addProduct({ ...account, id });
    else actions.updateAccount({ ...account, id }, planFee);
    closeAndFocus(isNew ? `edit-${id}` : opener.current);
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

  // However it closes. After a save, this does nothing.
  useEffect(() => () => (dialog?.kind === "json" ? dialog.onDone?.() : undefined), [dialog]);

  useEffect(() => {
    const controller = new AbortController();
    void registerTools(
      (product, id) =>
        new Promise((onDone) => {
          opener.current = "add";
          setDialog({ kind: "json", id, product, onDone });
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
            {lastSplit === null ? (
              <div style={{ height: CHART_HEIGHT }} />
            ) : (
              <Staircase simulation={lastSplit} total={lastSplit.total ?? total} />
            )}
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
            Restaurar lista inicial
          </button>
          <button
            type="button"
            id="add"
            className="primary"
            onClick={() => {
              opener.current = "add";
              setDialog({ kind: "account" });
            }}
          >
            Añadir producto
          </button>
        </div>
        {wasOutdated && savedListId !== initialListId && (
          <div className="notice newer-list">
            <p role="status">
              Hay una lista inicial más nueva, con productos e intereses actualizados.
              {products.some(({ id }) => isUngrouped(id) && !excluded.includes(id)) &&
                " La tuya suma productos que no se pueden combinar, como los planes de Revolut, y el resultado puede salir demasiado alto."}{" "}
              Restaurarla reemplaza tus cambios en los productos y conserva los datos que has rellenado.
            </p>
            <button type="button" onClick={() => setDialog({ kind: "restore" })}>
              Restaurar lista
            </button>
            <button type="button" onClick={dismissInitialList}>
              Descartar
            </button>
          </div>
        )}
        {products.length === 0 ? (
          <p className="notice">No hay productos. Añade uno o restaura la lista inicial.</p>
        ) : (
          <ResultsTable simulation={simulation} showAmounts={total !== null} animated={answered} onEdit={editRow} />
        )}
        <p className="footnote">
          La lista está ordenada por TAE neta: con opciones, la de la elegida; con tramos, su media ponderada. Primero
          van los productos a los que les falta un dato para calcularla.
          {total !== null &&
            " El interés neto de cada fila es el de un año, antes de la comisión, que se descuenta abajo."}
        </p>
      </section>

      {dialog?.kind === "account" && (
        <AccountDialog
          account={dialog.account}
          parent={dialog.parent}
          onSave={saveAccount}
          onDelete={deleteProduct}
          onEditJson={(values) => {
            const id = dialog.account?.id;
            const product = values
              ? { ...values.account, id: id ?? newId() }
              : (dialog.account ?? createProviderExample());
            setDialog({ kind: "json", id, product });
          }}
          onEditProvider={(values) => {
            if (!dialog.parent || !dialog.account) return;
            const account = values ? { ...values.account, id: dialog.account.id } : dialog.account;
            const provider = replaceAccount(dialog.parent.provider, account, values?.planFee);
            if (provider.kind === "provider") setDialog({ kind: "provider", provider });
          }}
          onClose={() => closeAndFocus(opener.current)}
        />
      )}
      {dialog?.kind === "provider" && (
        <ProviderDialog
          provider={dialog.provider}
          onSave={(provider) => saveProduct(provider, provider.id)}
          onDelete={deleteProduct}
          onEditJson={(product) => setDialog({ kind: "json", id: product.id, product })}
          onClose={() => closeAndFocus(opener.current)}
        />
      )}
      {dialog?.kind === "json" && (
        <JsonDialog
          title={
            dialog.id === undefined
              ? "Añadir producto"
              : `Editar ${(products.find(({ id }) => id === dialog.id) ?? dialog.product).name}`
          }
          product={dialog.product}
          otherProducts={products.filter(({ id }) => id !== dialog.id)}
          onSave={(product) => {
            saveProduct(product, dialog.id);
            dialog.onDone?.(product);
          }}
          onClose={() => closeAndFocus(opener.current)}
        />
      )}
      {dialog?.kind === "restore" && (
        <ConfirmDialog
          title="¿Restaurar la lista inicial?"
          confirmLabel="Restaurar lista"
          onConfirm={restoreProducts}
          onClose={() => setDialog(null)}
        >
          Se perderán los productos que has añadido y los cambios que has hecho en la lista, y todos quedarán activados.
          El dinero total y los datos que has escrito en la tabla no cambian.
        </ConfirmDialog>
      )}
    </div>
  );
}
