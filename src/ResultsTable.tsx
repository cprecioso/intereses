import type { AccountResult, ProductResult, Share, Simulation } from "./calc";
import { formatEuros, formatNumber, formatPercent, formatPercentRange } from "./numbers";
import { ParameterFields } from "./ParameterFields";
import { getExcluded, hasPlanChoice } from "./parameters";
import type { Account, Amount, Plan, Provider } from "./schemas";
import { useStore } from "./store";

interface Handlers {
  onEditAccount: (account: Account, parent?: { provider: Provider; plan: Plan }) => void;
  onEditProvider: (provider: Provider) => void;
}

interface Props extends Handlers {
  simulation: Simulation;
  /** False while there is no total: there are no amounts to show. */
  showAmounts: boolean;
}

// The explicit roles keep the table's semantics on phones, where CSS turns the rows into grids.
export function ResultsTable({ simulation, showAmounts, ...handlers }: Props) {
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
            TAE tras impuestos
          </th>
          <th role="columnheader" className="number">
            Comisión al año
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
          <ProductRows key={getId(result)} result={result} showAmounts={showAmounts} {...handlers} />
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

const getId = (result: ProductResult) => ("plans" in result ? result.provider.id : result.account.id);

interface ProductRowsProps extends Handlers {
  result: ProductResult;
  showAmounts: boolean;
}

function ProductRows({ result, showAmounts, onEditAccount, onEditProvider }: ProductRowsProps) {
  if (!("plans" in result)) {
    const { account, yearlyFee } = result;
    return (
      <Row
        ids={[account.id]}
        name={account.name}
        account={result}
        share={result}
        yearlyFee={yearlyFee}
        showAmounts={showAmounts}
        onEdit={() => onEditAccount(account)}
      />
    );
  }

  const { provider, plans } = result;
  const chosen = plans.find(({ allocated }) => allocated > 0);
  return (
    <>
      <ProviderRow provider={provider} chosen={chosen?.plan} showAmounts={showAmounts} onEdit={onEditProvider} />
      {plans.map((planResult) => {
        const { plan, accounts, yearlyFee } = planResult;
        const only = accounts.length === 1 ? accounts[0] : undefined;
        return [
          <Row
            key={plan.id}
            level={1}
            parentIds={[provider.id]}
            // With a single account, both are the same row.
            ids={only ? [plan.id, only.account.id] : [plan.id]}
            name={plan.name}
            fullName={`${provider.name}, ${plan.name}`}
            detail={only?.account.name}
            account={only}
            share={{ ...planResult, skipped: planResult.skipped ?? only?.skipped ?? null }}
            yearlyFee={yearlyFee + (only?.yearlyFee ?? 0)}
            isPlan
            hasSwitch={!hasPlanChoice(provider)}
            showAmounts={showAmounts}
            onEdit={() => (only ? onEditAccount(only.account, { provider, plan }) : onEditProvider(provider))}
          />,
          ...(only ? [] : accounts).map((accountResult) => (
            <Row
              key={accountResult.account.id}
              level={2}
              parentIds={[provider.id, plan.id]}
              ids={[accountResult.account.id]}
              name={accountResult.account.name}
              fullName={`${provider.name}, ${plan.name}, ${accountResult.account.name}`}
              account={accountResult}
              share={accountResult}
              yearlyFee={accountResult.yearlyFee || undefined}
              showAmounts={showAmounts}
              onEdit={() => onEditAccount(accountResult.account, { provider, plan })}
            />
          )),
        ];
      })}
    </>
  );
}

interface ProviderRowProps {
  provider: Provider;
  chosen: Plan | undefined;
  showAmounts: boolean;
  onEdit: (provider: Provider) => void;
}

function ProviderRow({ provider, chosen, showAmounts, onEdit }: ProviderRowProps) {
  const active = useStore(({ excluded }) => !excluded.includes(provider.id));
  return (
    <tr role="row" className={`provider${active ? "" : " off"}`}>
      <td role="cell" className="toggle">
        <Toggle ids={[provider.id]} name={provider.name} checked={active} />
      </td>
      <th role="rowheader" scope="row" className="name" colSpan={showAmounts ? 8 : 6}>
        {provider.name}
        {!hasPlanChoice(provider) && (
          <small>{chosen ? `Plan elegido: ${chosen.name}` : "Se usa un plan como mucho"}</small>
        )}
        <ParameterFields productId={provider.id} />
      </th>
      <td role="cell" className="edit">
        <EditButton id={provider.id} name={provider.name} onClick={() => onEdit(provider)} />
      </td>
    </tr>
  );
}

interface RowProps {
  /** How deep it is in its product. */
  level?: 0 | 1 | 2;
  parentIds?: string[];
  /** What the switch turns on and off. The first one is the row's own. */
  ids: string[];
  name: string;
  /** With its provider and plan, for screen readers. */
  fullName?: string;
  detail?: string;
  /** Leave out if the row is a plan with several accounts, which have their own rows. */
  account?: AccountResult;
  share: Share;
  yearlyFee?: number;
  isPlan?: boolean;
  /** False if the user chooses the plan in the provider's row. */
  hasSwitch?: boolean;
  showAmounts: boolean;
  onEdit: () => void;
}

function Row({
  level = 0,
  parentIds = [],
  ids,
  name,
  fullName = name,
  detail,
  account,
  share,
  yearlyFee,
  isPlan = false,
  hasSwitch = true,
  showAmounts,
  onEdit,
}: RowProps) {
  const checked = useStore((state) => !ids.some((id) => getExcluded(state).includes(id)));
  const parentActive = useStore((state) => !parentIds.some((id) => getExcluded(state).includes(id)));
  const { allocated, interest } = share;
  const state = allocated > 0 ? "funded" : checked && parentActive ? "" : "off";
  const note = explain(share, isPlan, yearlyFee, account?.account);
  return (
    <tr role="row" className={`level-${level} ${state}`}>
      <td role="cell" className="toggle">
        {hasSwitch && <Toggle ids={ids} name={fullName} checked={checked} disabled={!parentActive} />}
      </td>
      <th role="rowheader" scope="row" className="name">
        {name}
        {detail && <small>{detail}</small>}
        {account && account.brackets.length > 1 && <Brackets {...account} />}
        {note && <small>{note}</small>}
        {level === 0 && <ParameterFields productId={ids[0]} />}
      </th>
      <td role="cell" className="number detail" data-label="TAE">
        {account && formatRates(account.brackets.map(({ tae }) => tae))}
      </td>
      <td role="cell" className="number detail" data-label="TIN">
        {account && formatRates(account.brackets.map(({ tin }) => tin))}
      </td>
      <td role="cell" className="number detail" data-label="Máximo">
        {account && (
          <>
            {account.account.max === null ? "Sin límite" : formatAmount(account.account.max)}
            {account.account.min !== null && <small>Mín. {formatAmount(account.account.min)}</small>}
          </>
        )}
      </td>
      <td role="cell" className="number net-rate" data-label="TAE tras imp.">
        {account && formatRates(account.brackets.map(({ netRate }) => netRate))}
      </td>
      <td role="cell" className="number detail" data-label="Comisión al año">
        {yearlyFee !== undefined && formatEuros(yearlyFee)}
      </td>
      {showAmounts && (
        <>
          <td role="cell" className="number amount" data-label="Cantidad">
            {formatEuros(allocated)}
          </td>
          <td role="cell" className="number interest" data-label="Interés neto">
            {formatEuros(interest)}
          </td>
        </>
      )}
      <td role="cell" className="edit">
        <EditButton id={account?.account.id ?? ids[0]} name={fullName} onClick={onEdit} />
      </td>
    </tr>
  );
}

interface ToggleProps {
  ids: string[];
  name: string;
  checked: boolean;
  disabled?: boolean;
}

function Toggle({ ids, name, checked, disabled }: ToggleProps) {
  const toggle = useStore((state) => state.toggle);
  return (
    <input
      type="checkbox"
      role="switch"
      aria-label={`Usar ${name}`}
      checked={checked}
      disabled={disabled}
      onChange={() => toggle(...ids)}
    />
  );
}

function EditButton({ id, name, onClick }: { id: string; name: string; onClick: () => void }) {
  return (
    <button type="button" id={`edit-${id}`} aria-label={`Editar ${name}`} onClick={onClick}>
      Editar
    </button>
  );
}

/** Each rate is only for the money in its bracket. */
function Brackets({ account, brackets }: AccountResult) {
  return (
    <small>
      Por tramos ({account.rate.periodicity === 1 ? "TAE" : "TIN"}):{" "}
      {brackets
        .map(({ tae, tin }, i) => {
          const rate = formatPercent(account.rate.periodicity === 1 ? tae : tin);
          return i === brackets.length - 1
            ? `${rate} a partir de ahí`
            : `${rate} hasta ${formatEnd(brackets[i + 1].from)}`;
        })
        .join("; ")}
      .
    </small>
  );
}

const formatAmount = (amount: Amount) => (typeof amount === "number" ? formatEuros(amount) : "Falta");

const formatEnd = (amount: Amount) => (typeof amount === "number" ? `${formatNumber(amount)} €` : "el dato que falta");

function formatRates(rates: number[]): string {
  return formatPercentRange(Math.min(...rates), Math.max(...rates));
}

function explain({ skipped }: Share, isPlan: boolean, yearlyFee = 0, account?: Account): string | null {
  if (skipped === null) return null;
  const start = isPlan ? "No se usa porque" : "No recibe dinero porque";
  if (skipped.reason === "no-return") return `${start} no rinde nada después de impuestos.`;
  const hasBrackets = typeof account?.rate.interest === "object";
  if (skipped.loss === null) {
    return `${start} tu dinero no llega ${hasBrackets && !account.min ? "al tramo que más rinde" : "al mínimo"}.`;
  }
  const limits = [yearlyFee > 0 && "su comisión", account?.min && "su mínimo", hasBrackets && "sus tramos"].filter(
    Boolean,
  );
  const why = limits.length > 0 ? `, con ${limits.join(" y ")},` : "";
  return skipped.loss < 0.005
    ? `${start}${why} no ganarías más en total.`
    : `${start}${why} ganarías ${formatEuros(skipped.loss)} menos al año en total.`;
}
