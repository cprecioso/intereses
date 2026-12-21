import { useEffect, useRef, useState } from "react";
import { AccountDialog } from "./AccountDialog";
import type { AccountValues } from "./accountForm";
import { getActiveAccounts } from "./calc";
import { ConfirmDialog } from "./ConfirmDialog";
import { JsonDialog } from "./JsonDialog";
import { formatEuros, parseOptionalEuros, parsePercent } from "./numbers";
import { applyParameters, getMissing } from "./parameters";
import { createProviderExample, newId } from "./productJson";
import { ProviderDialog } from "./ProviderDialog";
import { ResultsTable } from "./ResultsTable";
import { getAccounts, type Account, type Plan, type Product, type Provider } from "./schemas";
import { SettingField } from "./SettingField";
import { CHART_HEIGHT, Staircase } from "./Staircase";
import { useStore, useWarning } from "./store";
import { isUngrouped } from "./toVersion5";
import { useSimulation } from "./useSimulation";

type Dialog =
  | { kind: "account"; account?: Account; parent?: { provider: Provider; plan: Plan } }
  | { kind: "provider"; provider: Provider }
  /** Without `id`, it's a new product. */
  | { kind: "json"; id?: string; product: Product }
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
  const { products, total, taxRate, excluded, parameters, ...actions } = useStore();
  const warning = useWarning();

  const [dialog, setDialog] = useState<Dialog>(null);
  const focusNext = useRef<string | null>(null);
  const used = applyParameters({ products, parameters, excluded });
  const { simulation, lastSplit, status } = useSimulation(used.products, total, taxRate, used.excluded);
  // Until the first split arrives, its place stays empty.
  const waiting = total !== null && lastSplit === null;
  const canUseAny = getActiveAccounts(used.products, used.excluded).length > 0;
  const missing = products.flatMap((product) => {
    const names = getMissing(product, { parameters, excluded }).map(({ name }) => `«${name}»`);
    return names.length > 0 ? [`${list.format(names)} de ${product.name}`] : [];
  });

  // The products in the table have values instead of references. The dialogs need the saved ones.
  function editAccount({ id }: Account) {
    setDialog({ kind: "account", ...products.flatMap(getAccounts).find(({ account }) => account.id === id) });
  }

  function editProvider({ id }: Provider) {
    const provider = products.find((product) => product.id === id);
    if (provider?.kind === "provider") setDialog({ kind: "provider", provider });
  }

  function saveAccount(values: AccountValues) {
    const id = (dialog?.kind === "account" && dialog.account?.id) || newId();
    if (dialog?.kind === "account" && dialog.account) actions.updateAccount({ ...values, id });
    else actions.addProduct({ ...values, id });
    closeAndFocus(`edit-${id}`);
  }

  function saveProduct(product: Product, id?: string) {
    if (id === undefined) actions.addProduct(product);
    else actions.replaceProduct(id, product);
    closeAndFocus(`edit-${product.id}`);
  }

  function deleteProduct(id: string) {
    actions.deleteProduct(id);
    closeAndFocus("add");
  }

  function restoreProducts() {
    actions.restoreProducts();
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
            onChange={actions.setTotal}
          />
          <SettingField
            label="Impuestos"
            unit="%"
            value={taxRate}
            scale={100}
            parse={parsePercent}
            onChange={actions.setTaxRate}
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
                      Object.values(simulation.shares).some(({ skipped }) => skipped)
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
          <button type="button" id="add" className="primary" onClick={() => setDialog({ kind: "account" })}>
            Añadir producto
          </button>
        </div>
        {products.some(({ id }) => isUngrouped(id) && !excluded.includes(id)) && (
          <p className="notice">
            Tu lista es de una versión anterior: suma productos que no se pueden combinar, como los planes de Revolut, y
            el resultado puede salir demasiado alto. Restaura la lista inicial para tenerlos agrupados; perderás los
            cambios que hayas hecho en la lista.
          </p>
        )}
        {products.length === 0 ? (
          <p className="notice">No hay productos. Añade uno o restaura la lista inicial.</p>
        ) : (
          <ResultsTable
            simulation={simulation}
            showAmounts={total !== null}
            onEditAccount={editAccount}
            onEditProvider={editProvider}
          />
        )}
        <p className="footnote">
          Los productos se ordenan por su TAE tras impuestos, que no descuenta la comisión. Cuando hay varios planes,
          cuenta el que más rinde.
          {total !== null &&
            " El interés neto sí la descuenta: se paga entera si el producto o el plan recibe dinero, y nada si no. El dinero se reparte entre los productos activados de la forma que da más interés neto en total, con un plan como mucho de cada uno."}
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
            const product = values ? { ...values, id: id ?? newId() } : (dialog.account ?? createProviderExample());
            setDialog({ kind: "json", id, product });
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "provider" && (
        <ProviderDialog
          provider={dialog.provider}
          onSave={(provider) => saveProduct(provider, provider.id)}
          onDelete={deleteProduct}
          onEditJson={(product) => setDialog({ kind: "json", id: product.id, product })}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "json" && (
        <JsonDialog
          title={dialog.id === undefined ? "Añadir producto" : `Editar ${dialog.product.name}`}
          product={dialog.product}
          otherProducts={products.filter(({ id }) => id !== dialog.id)}
          onSave={(product) => saveProduct(product, dialog.id)}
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
          Se perderán los productos que has añadido y los cambios que has hecho en la lista, y todos quedarán activados.
          El dinero total, los impuestos y los datos que has escrito en la tabla no cambian.
        </ConfirmDialog>
      )}
    </main>
  );
}
