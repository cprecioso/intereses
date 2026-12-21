import { useId } from "react";
import { getMissing, parseParameter } from "./parameters";
import type { Parameter, Product } from "./schemas";
import { SettingField } from "./SettingField";
import { useStore } from "./store";

const list = new Intl.ListFormat("es-ES");

/** What the user has to say about a product, in its row. */
export function ParameterFields({ productId }: { productId: string }) {
  const { products, parameters: values, excluded, setParameter } = useStore();
  const product = products.find(({ id }) => id === productId);
  if (!product?.parameters?.length) return null;

  const missing = getMissing(product, { parameters: values, excluded });
  return (
    <div className="parameters">
      {product.parameters.map((parameter) => {
        const { kind, id, name } = parameter;
        const value = values[id];
        return kind === "plan" ? (
          <PlanField key={id} parameter={parameter} product={product} />
        ) : (
          <SettingField
            key={id}
            label={name}
            unit="€"
            value={typeof value === "number" ? value : null}
            parse={(text) => parseParameter(text, id, product, values)}
            onChange={(value) => setParameter(id, value)}
          />
        );
      })}
      {missing.length > 0 && (
        <p className="hint">Para que reciba dinero, rellena {list.format(missing.map(({ name }) => `«${name}»`))}.</p>
      )}
    </div>
  );
}

function PlanField({ parameter, product }: { parameter: Parameter; product: Product }) {
  const id = useId();
  const value = useStore(({ parameters }) => parameters[parameter.id]);
  const setParameter = useStore((state) => state.setParameter);
  const plans = product.kind === "provider" ? product.plans : [];
  return (
    <div className="setting">
      <label htmlFor={id}>{parameter.name}</label>
      <div className="setting-input">
        <select
          id={id}
          value={plans.find((plan) => plan.id === value)?.id ?? ""}
          onChange={(event) => setParameter(parameter.id, event.target.value || null)}
        >
          <option value="">Sin elegir</option>
          {plans.map((plan) => (
            <option key={plan.id} value={plan.id}>
              {plan.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
