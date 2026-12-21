/** The page without any data. It shows no numbers, because the saved ones may be different. */
export function Loading() {
  return (
    <main>
      <h1>Intereses</h1>

      <section className="overview" aria-label="Resumen">
        <div className="settings">
          <LoadingField id="loading-total" label="Dinero total" unit="€" />
          <LoadingField id="loading-tax-rate" label="Impuestos" unit="%" />
        </div>
        <p className="empty" role="status">
          Cargando tus datos…
        </p>
      </section>

      <section aria-labelledby="products-title">
        <div className="products-header">
          <h2 id="products-title">Productos</h2>
          <button type="button" disabled>
            Restaurar lista inicial
          </button>
          <button type="button" className="primary" disabled>
            Añadir producto
          </button>
        </div>
        <p className="footnote">
          La TAE final es lo que rinde un producto en un año, después de impuestos y comisiones. El dinero se reparte de
          mayor a menor TAE final entre los productos activados.
        </p>
      </section>
    </main>
  );
}

function LoadingField({ id, label, unit }: { id: string; label: string; unit: string }) {
  return (
    <div className="setting">
      <label htmlFor={id}>{label}</label>
      <div className="setting-input">
        <input id={id} type="text" autoComplete="off" disabled />
        <span aria-hidden="true">{unit}</span>
      </div>
    </div>
  );
}
