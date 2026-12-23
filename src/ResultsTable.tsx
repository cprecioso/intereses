import { useId, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { getAccounts, hasPlanChoice } from "./accounts";
import { AnimatedTable } from "./AnimatedTable";
import { getBrackets, getRate, TAX_RATE, type Row, type Simulation } from "./calc";
import { IconButton } from "./IconButton";
import { getName } from "./names";
import { formatEuros, formatLimits, formatNumber, formatPercent, formatPercentRange } from "./numbers";
import { AmountField, ParameterFields } from "./ParameterFields";
import { fillIn, getExcluded, isTermExcluded } from "./parameters";
import type { Account, Plan, Product } from "./schemas";
import { useStore } from "./store";

interface Props {
  simulation: Simulation;
  /** False while there is no total: there are no amounts to show. */
  showAmounts: boolean;
  animated: boolean;
  /** The user may be about to edit one. */
  onNearEdit: () => void;
  onEdit: (row: Row) => void;
}

// The explicit roles keep the table's semantics on phones, where CSS turns the rows into grids.
export function ResultsTable({ simulation, showAmounts, animated, onNearEdit, onEdit }: Props) {
  const state = useStore();
  const excluded = getExcluded(state);

  return (
    <AnimatedTable role="table" aria-labelledby="products-title" animated={animated}>
      <thead role="rowgroup">
        <tr role="row">
          <th role="columnheader">Producto</th>
          <th role="columnheader" className="number" aria-label="TAE neta">
            TAE neta
            <Info label="Cómo se calcula la TAE neta" tooltip="Ver cómo se calcula">
              Es el porcentaje que ganas en un año después de impuestos, contando con que los intereses de cada pago
              también dan intereses. Lo que pasa del máximo no los da, así que una cuenta llena o casi llena gana algo
              menos. Parte de la TAE o el TIN del producto y resta los impuestos una vez al año o en cada pago, según el
              producto. Supone unos impuestos del {formatNumber(TAX_RATE * 100)}&nbsp;%, los de los primeros
              6.000&nbsp;€ al año de rentas del ahorro en España; el resto paga más. Por ejemplo, con impuestos una vez
              al año, una TAE del 4&nbsp;% se queda en el {formatPercent(0.04 * (1 - TAX_RATE))}. No descuenta la
              comisión.
            </Info>
          </th>
          <th role="columnheader" className="number">
            Comisión anual
          </th>
          <th role="columnheader" className="number limits">
            Mín. y máx.
          </th>
          {showAmounts && (
            <>
              <th role="columnheader" className="number">
                Cantidad
              </th>
              <th role="columnheader" className="number">
                Interés neto
              </th>
            </>
          )}
          <th role="columnheader">
            <span className="visually-hidden">Activo</span>
          </th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {simulation.rows.map((row, i, rows) => (
          <ProductRow
            key={getKey(row)}
            row={row}
            active={![row.product.id, row.plan?.id, row.account?.id].some((id) => id && excluded.includes(id))}
            saved={state.products.find(({ id }) => id === row.product.id) ?? row.product}
            isFirst={rows.findIndex(({ product }) => product === row.product) === i}
            showAmounts={showAmounts}
            onNearEdit={onNearEdit}
            onEdit={() => onEdit(row)}
          />
        ))}
      </tbody>
      {showAmounts && (
        <tfoot role="rowgroup">
          {simulation.fees > 0 && (
            <tr role="row">
              <th role="rowheader" scope="row" colSpan={4} className="label">
                Comisiones
              </th>
              <td role="cell" className="amount" />
              <td role="cell" className="number interest">
                {formatEuros(-simulation.fees)}
              </td>
              <td role="cell" className="toggle" />
            </tr>
          )}
          <tr role="row" className="total">
            <th role="rowheader" scope="row" colSpan={4} className="label">
              Total
            </th>
            <td role="cell" className="number amount">
              {formatEuros(simulation.allocated)}
            </td>
            <td role="cell" className="number interest">
              {formatEuros(simulation.interest)}
            </td>
            <td role="cell" className="toggle" />
          </tr>
        </tfoot>
      )}
    </AnimatedTable>
  );
}

/** If the user changes the plan, its accounts take the place of the old ones, so that the field keeps the focus. */
function getKey({ id, product, plan, account }: Row): string {
  return plan && account && hasPlanChoice(product) && id !== product.id
    ? `${product.id} ${plan.accounts.indexOf(account)}`
    : id;
}

interface ProductRowProps {
  row: Row;
  /** The saved one, with references. */
  saved: Product;
  active: boolean;
  /** Of its product. It has the fields. */
  isFirst: boolean;
  showAmounts: boolean;
  onNearEdit: () => void;
  onEdit: () => void;
}

function ProductRow({ row, saved, active, isFirst, showAmounts, onNearEdit, onEdit }: ProductRowProps) {
  const { id, product, plan, account, rate, yearlyFee, sharedFee, share } = row;
  const toggle = useStore((state) => state.toggle);
  const excludedTerm = useStore((state) => state.excludedTerm);
  const accounts = account ? [account] : getAccounts(saved).map(({ account }) => account);
  // Its switch couldn't turn it on.
  const isLocked = isTermExcluded(accounts, excludedTerm);
  const name = getName(product, plan, account);
  const note = active && explain(row);
  const className = share ? "funded" : active ? "" : "off";
  const parts = { row, saved, name, className, showAmounts };
  const showPlans = id === product.id && hasPlanChoice(product);
  // The lines below have their own rates.
  const hasParts = showPlans || typeof account?.rate.interest === "object";
  return (
    <>
      <tr role="row" className={className}>
        <th role="rowheader" scope="row" className="name" aria-label={name}>
          <div>
            <span>{name}</span>
            <IconButton
              icon="edit"
              id={`edit-${id}`}
              label={`Editar ${name}`}
              tooltip="Editar"
              onPointerEnter={onNearEdit}
              onFocus={onNearEdit}
              onClick={onEdit}
            />
            {plan && id !== product.id && <PlanField saved={saved} plan={plan} name={name} />}
            {isFirst && <ParameterFields product={saved} />}
            {isLocked && <small>Desactivado por su plazo</small>}
          </div>
        </th>
        <td role="cell" className="number net-rate">
          {!hasParts && rate !== undefined && formatPercent(rate)}
        </td>
        <td role="cell" className="number fee">
          {yearlyFee > 0 && <div>{formatEuros(yearlyFee)}</div>}
          {sharedFee > 0 && (
            <div>
              <small>compartida</small> {formatEuros(sharedFee)}
            </div>
          )}
          {yearlyFee + sharedFee === 0 && <None label={account ? "Sin comisión" : "Falta un dato"} />}
        </td>
        <td role="cell" className="number limits">
          {account ? formatLimits(account.min, account.max) : <None label="Falta un dato" />}
        </td>
        {showAmounts && (
          <>
            <td role="cell" className="number amount">
              {note && (
                <Info label={`Por qué no se usa ${name}`} tooltip="Ver por qué no se usa">
                  {note}
                </Info>
              )}
              {share ? formatEuros(share.allocated) : <None label={formatEuros(0)} />}
            </td>
            <td role="cell" className="number interest">
              {share ? formatEuros(share.interest) : <None label={formatEuros(0)} />}
            </td>
          </>
        )}
        <td role="cell" className="toggle">
          <IconButton
            icon={active ? "on" : "off"}
            role="switch"
            aria-checked={active}
            label={`Usar ${name}`}
            tooltip={isLocked ? "Desactivado por su plazo" : active ? "Desactivar" : "Activar"}
            disabled={isLocked}
            onClick={() => toggle(id)}
          />
        </td>
      </tr>
      {showPlans && <Plans {...parts} />}
      <Brackets {...parts} />
    </>
  );
}

function Info({ label, tooltip, children }: { label: string; tooltip: string; children: ReactNode }) {
  const id = useId();
  return (
    <>
      <IconButton icon="info" label={label} tooltip={tooltip} popoverTarget={id} />
      <div id={id} popover="auto" className="info">
        {children}
      </div>
    </>
  );
}

function None({ label }: { label: string }) {
  return (
    <span className="none">
      <span aria-hidden="true">–</span>
      <span className="visually-hidden">{label}</span>
    </span>
  );
}

interface PartsProps {
  row: Row;
  /** The saved one, with references. */
  saved: Product;
  name: string;
  className: string;
  showAmounts: boolean;
}

/** To change the plan, once its accounts have rows of their own. */
function PlanField({ saved, plan, name }: { saved: Product; plan: Plan; name: string }) {
  const setParameter = useStore((state) => state.setParameter);
  const choice = saved.parameters?.find(({ kind }) => kind === "plan");
  if (!choice || saved.kind === "account") return null;
  return (
    <select
      aria-label={`${choice.name}, para ${name}`}
      data-choice={choice.id}
      value={plan.id}
      onChange={(event) => setParameter(choice.id, event.target.value)}
    >
      <optgroup label={choice.name}>
        {saved.plans.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </optgroup>
    </select>
  );
}

/** The plans, to choose one. */
function Plans({ row, saved, name, ...props }: PartsProps) {
  const { parameters, excludedTerm, setParameter } = useStore();
  const choice = saved.parameters?.find(({ kind }) => kind === "plan");
  const product = fillIn(saved, parameters);
  if (!choice || product.kind === "account") return null;

  /** Without those that are off by their term, unless all are. */
  function getUsable(accounts: Account[]) {
    const usable = accounts.filter((account) => !isTermExcluded([account], excludedTerm));
    return usable.length > 0 ? usable : accounts;
  }

  function choose(parameterId: string, planId: string) {
    flushSync(() => setParameter(parameterId, planId));
    // If its accounts have rows of their own now, this line is gone.
    document.querySelector<HTMLElement>(`[data-choice="${CSS.escape(parameterId)}"]`)?.focus();
  }

  return product.plans.map(({ id, name: plan, accounts }) => (
    <Part
      key={id}
      {...props}
      label={`${name}, ${plan}`}
      rate={formatRates(getUsable(accounts).map((account) => getRate(getBrackets(account))))}
    >
      <label className="radio">
        <input
          type="radio"
          name={choice.id}
          aria-label={`${plan}, ${choice.name}, para ${name}`}
          checked={row.plan?.id === id}
          onChange={() => choose(choice.id, id)}
        />
        {plan}
      </label>
    </Part>
  ));
}

function formatRates(rates: (number | undefined)[]): string | undefined {
  const known = rates.filter((rate) => rate !== undefined);
  return known.length === rates.length ? formatPercentRange(Math.min(...known), Math.max(...known)) : undefined;
}

/** Each rate is only for the money in its bracket. */
function Brackets({ row, saved, name, ...props }: PartsProps) {
  const account = getAccounts(saved).find(({ account }) => account.id === row.account?.id)?.account;
  if (typeof account?.rate.interest !== "object") return null;
  return (
    <>
      {account.rate.interest.map(({ from: savedFrom }, i) => {
        const { from, end, size, rate } = row.brackets[i];
        // One with a field stays, to be able to change it.
        if (typeof savedFrom === "number" && end <= savedFrom) return null;
        const hasEnd = end < Infinity;
        const range = formatLimits(from === 0 && hasEnd ? null : from, hasEnd ? end : null);
        return (
          <Part
            key={i}
            {...props}
            label={`${name}, tramo ${i + 1}`}
            rate={formatPercent(rate)}
            amount={typeof from === "number" ? Math.min(size, (row.share?.allocated ?? 0) - from) : 0}
          >
            {typeof savedFrom === "object" ? (
              <AmountField product={saved} parameterId={savedFrom.parameter} label="Desde" />
            ) : (
              range
            )}
          </Part>
        );
      })}
    </>
  );
}

interface PartProps {
  className: string;
  label: string;
  rate: string | undefined;
  amount?: number;
  showAmounts: boolean;
  children: ReactNode;
}

/** A line of the row above. */
function Part({ className, label, rate, amount = 0, showAmounts, children }: PartProps) {
  return (
    <tr role="row" className={`part ${className}`}>
      <th role="rowheader" scope="row" className="name" aria-label={label}>
        {children}
      </th>
      <td role="cell" className="number net-rate">
        {rate}
      </td>
      <td role="cell" className="limits" colSpan={2} />
      {showAmounts && (
        <>
          <td role="cell" className="number amount">
            {amount > 0 && formatEuros(amount)}
          </td>
          <td role="cell" className="interest" />
        </>
      )}
      <td role="cell" className="toggle" />
    </tr>
  );
}

function explain({ product, plan, account, skipped }: Row): string | null {
  if (!skipped) return null;
  if (skipped.reason === "no-return") return "Sigue activado, pero no rinde nada después de impuestos.";
  if (skipped.reason === "minimum") return "Sigue activado, pero tu dinero no llega a su mínimo.";
  const { loss, fee, otherPlan } = skipped;
  const result = loss < 0.005 ? "no ganarías más" : `ganarías ${formatEuros(loss)} menos`;
  // Without the fee, using it would be better.
  if (loss < fee - 0.005) {
    const payment = `${formatEuros(fee)} al año de ${plan && !account?.fee ? plan.name : "comisión"}`;
    const instead = otherPlan ? ` en vez de usar ${otherPlan}` : "";
    return `Sigue activado, pero ahora no compensa pagar los ${payment}${instead}: ${result}.`;
  }
  if (otherPlan) {
    return `Sigue activado, pero de ${product.name} solo se usa un plan, y ahora es ${otherPlan}. Con este ${result} al año.`;
  }
  const limits = [fee > 0 && "su comisión", account?.min && "su mínimo"].filter(Boolean).join(" y ");
  return `Sigue activado, pero con ${limits} ${result} al año en total.`;
}
