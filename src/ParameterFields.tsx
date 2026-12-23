import { getAccounts } from "./accounts";
import { getMissing, parseParameter } from "./parameters";
import type { Product } from "./schemas";
import { SettingField } from "./SettingField";
import { useStore } from "./store";

/** What the user has to say about a product, except its plan and where its brackets start: their lines have that. */
export function ParameterFields({ product }: { product: Product }) {
  const { parameters: values, excluded, excludedTerm } = useStore();
  const missing = getMissing(product, { parameters: values, excluded, excludedTerm });
  const limits = getAccounts(product).flatMap(({ account: { min, max } }) => [min, max]);
  return (
    <>
      {product.parameters
        ?.filter(({ id }) => limits.some((limit) => typeof limit === "object" && limit?.parameter === id))
        .map(({ id, name }) => (
          <AmountField key={id} product={product} parameterId={id} label={name} />
        ))}
      {/* The only thing to answer, so it says what the options are about. */}
      {product.parameters?.length === 1 && missing[0]?.kind === "plan" && <small>{missing[0].name}</small>}
      {missing.length > 0 && <small>No recibe dinero hasta que lo completes</small>}
    </>
  );
}

interface AmountFieldProps {
  /** The saved one, with references. */
  product: Product;
  parameterId: string;
  label: string;
}

/** With the parameter's name for screen readers, if the label is another. */
export function AmountField({ product, parameterId, label }: AmountFieldProps) {
  const { parameters: values, setParameter } = useStore();
  const name = product.parameters?.find(({ id }) => id === parameterId)?.name;
  const value = values[parameterId];
  return (
    <SettingField
      label={
        <>
          {label}
          {label !== name && <span className="visually-hidden">: {name}</span>}
        </>
      }
      unit="€"
      value={typeof value === "number" ? value : null}
      parse={(text) => parseParameter(text, parameterId, product, values)}
      onChange={(value) => setParameter(parameterId, value)}
    />
  );
}
