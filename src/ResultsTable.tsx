import type { Result, Simulation } from "./calc";
import { formatEuros, formatPercent } from "./numbers";
import type { Product } from "./schemas";
import { useStore } from "./store";

interface Props {
  simulation: Simulation;
  /** False while there is no total: there are no amounts to show. */
  showAmounts: boolean;
  onEdit: (product: Product) => void;
}

// The explicit roles keep the table's semantics on phones, where CSS turns the rows into grids.
export function ResultsTable({ simulation, showAmounts, onEdit }: Props) {
  return (
    <table role="table" aria-labelledby="products-title">
      <thead role="rowgroup">
        <tr role="row">
          <th role="columnheader">Activo</th>
          <th role="columnheader">Producto</th>
          <th role="columnheader" className="number">
            TAE
          </th>
          <th role="columnheader" className="number">
            TIN
          </th>
          <th role="columnheader" className="number">
            Máximo
          </th>
          <th role="columnheader" className="number">
            Comisión al año
          </th>
          <th role="columnheader" className="number">
            TAE final
          </th>
          {showAmounts && (
            <>
              <th role="columnheader" className="number">
                Cantidad
              </th>
              <th role="columnheader" className="number">
                Interés neto al año
              </th>
            </>
          )}
          <th role="columnheader">
            <span className="visually-hidden">Editar</span>
          </th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {simulation.results.map((result) => (
          <Row key={result.product.id} result={result} showAmounts={showAmounts} onEdit={onEdit} />
        ))}
      </tbody>
      {showAmounts && (
        <tfoot role="rowgroup">
          <tr role="row">
            <th role="rowheader" colSpan={7} className="total-label">
              Total
            </th>
            <td role="cell" className="number amount">
              {formatEuros(simulation.allocated)}
            </td>
            <td role="cell" className="number interest">
              {formatEuros(simulation.interest)}
            </td>
            <td role="cell" className="edit" />
          </tr>
        </tfoot>
      )}
    </table>
  );
}

function Row({ result, showAmounts, onEdit }: { result: Result } & Omit<Props, "simulation">) {
  const { product, allocated, interest } = result;
  const updateProduct = useStore((state) => state.updateProduct);
  const paysFeeOnLess = result.partlyFilled && result.yearlyFees > 0;
  return (
    <tr role="row" className={allocated > 0 ? "funded" : product.active ? undefined : "off"}>
      <td role="cell" className="toggle">
        <input
          type="checkbox"
          role="switch"
          aria-label={`Usar ${product.name}`}
          checked={product.active}
          onChange={() => updateProduct(product.id, { active: !product.active })}
        />
      </td>
      <th role="rowheader" scope="row" className="name">
        {product.name}
        {(paysFeeOnLess || interest < 0) && (
          <small>
            Con {formatEuros(allocated)} rinde un {formatPercent(interest / allocated)}, porque la comisión se paga
            entera.
          </small>
        )}
      </th>
      <td role="cell" className="number detail" data-label="TAE">
        {formatPercent(result.tae)}
      </td>
      <td role="cell" className="number detail" data-label="TIN">
        {formatPercent(result.tin)}
      </td>
      <td role="cell" className="number detail" data-label="Máximo">
        {product.max === null ? "Sin límite" : formatEuros(product.max)}
      </td>
      <td role="cell" className="number detail" data-label="Comisión al año">
        {formatEuros(result.yearlyFees)}
      </td>
      <td role="cell" className="number final" data-label="TAE final">
        {formatPercent(result.finalRate)}
      </td>
      {showAmounts && (
        <>
          <td role="cell" className="number amount" data-label="Cantidad">
            {formatEuros(allocated)}
          </td>
          <td
            role="cell"
            className={interest < 0 ? "number interest negative" : "number interest"}
            data-label="Interés neto"
          >
            {formatEuros(interest)}
          </td>
        </>
      )}
      <td role="cell" className="edit">
        <button
          type="button"
          id={`edit-${product.id}`}
          aria-label={`Editar ${product.name}`}
          onClick={() => onEdit(product)}
        >
          Editar
        </button>
      </td>
    </tr>
  );
}
