import { useId, useState } from "react";
import { productSchema } from "./schemas";
import { useStore } from "./store";
import { isUngrouped } from "./toVersion5";

/** If the user isn't logged in, GitHub encodes the URL again inside the one of its login page, which fails from 7000. */
const MAX_ENCODED_URL = 6500;

/** A link to suggest a product that isn't in the initial list, as it's saved. */
export function SuggestProduct({ productId }: { productId: string }) {
  const id = useId();
  const product = useStore(({ products }) => products.find(({ id }) => id === productId));
  const [copyFailed, setCopyFailed] = useState(false);
  const isInitial = useStore.getInitialState().products.some(({ id }) => id === productId) || isUngrouped(productId);
  if (!product || isInitial) return null;

  // Parsed, so that its fields are in the same order as in the initial list.
  const json = JSON.stringify(productSchema.parse(product), null, 2);
  const fullUrl = getIssueUrl(product.name, `\`\`\`json\n${json}\n\`\`\``);
  const isTooLong = encodeURIComponent(fullUrl).length > MAX_ENCODED_URL;
  const url = isTooLong ? getIssueUrl(product.name, "(Pega aquí el JSON, que la aplicación ha copiado)") : fullUrl;

  return (
    <div className="hint">
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        aria-describedby={`${id}-help`}
        onClick={() => {
          if (isTooLong) navigator.clipboard.writeText(json).catch(() => setCopyFailed(true));
        }}
      >
        Sugerir {product.name} para la lista de la app
      </a>
      <p id={`${id}-help`}>
        Abre un issue público en GitHub con los datos guardados de este producto y ninguno más. Necesitas una cuenta de
        GitHub. {isTooLong && "Es muy grande para el enlace: se copia su JSON para que lo pegues allí."}
      </p>
      {copyFailed && (
        <>
          <p id={`${id}-copy`} role="alert">
            El navegador no permite copiarlo. Cópialo desde aquí:
          </p>
          <textarea
            rows={6}
            readOnly
            value={json}
            aria-labelledby={`${id}-copy`}
            onFocus={(event) => event.target.select()}
          />
        </>
      )}
    </div>
  );
}

function getIssueUrl(name: string, json: string): string {
  const body = `Producto: \`${name}\`\n\n${json}\n\nEnlace a la página del banco con las condiciones: `;
  const query = new URLSearchParams({ title: `Añadir ${name} a la lista de la app`, body });
  return `https://github.com/cprecioso/intereses/issues/new?${query}`;
}
