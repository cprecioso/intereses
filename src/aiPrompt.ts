import { productJsonSchema } from "./productJsonSchema";

/**
 * What the user pastes in any AI chat. It must not have anything about their money.
 * @param current The JSON to update, if there is any.
 * @param request Which product they want, if there isn't.
 */
export function createPrompt(current: string | undefined, request: string): string {
  const task =
    current === undefined
      ? `Producto que quiero añadir: ${request.trim() || "pregúntame cuál es antes de responder"}`
      : `Actualiza este producto, que puede estar anticuado o incompleto, y conserva los "id" que ya tiene:

\`\`\`json
${current}
\`\`\``;

  return `Intereses (https://intereses.precioso.tech) es una aplicación que reparte el dinero entre cuentas remuneradas y depósitos para ganar lo máximo en un año, después de impuestos y comisiones. Necesito que escribas la definición de un producto, en JSON, para pegarla en ella.

${task}

Busca en internet las condiciones oficiales y vigentes en la web del banco, si puedes. Si no, usa los datos más recientes que encuentres: los revisaré antes de guardarlos. Pregúntame solo si no sabes el interés.

Reglas, además de las del JSON Schema del final:
- Es una cuenta o un depósito ("kind": "account") o, si el interés depende de la tarifa o de condiciones, un proveedor con planes ("kind": "provider"). Se usa un solo plan, con una o varias de sus cuentas.
- Los intereses son brutos y en tanto por uno: 0.025 es un 2,5 %.
- En "rate", "periodicity" es 1 si el interés es TAE. Si es TIN, es igual que "paymentPeriodicity".
- "paymentPeriodicity" es cuántas veces al año se pagan los intereses: 12 si es cada mes, 4 en un depósito a 3 meses.
- Si hay tramos, "interest" es una lista que empieza con "from": 0. Cada tipo se aplica solo al dinero de su tramo. Si a partir de una cantidad no hay interés, usa "max" y no un tramo al 0 %.
- "taxTiming" es "payment" si el banco retiene los impuestos en cada pago, como los que operan con sucursal en España, y "year" si no retiene y se pagan en la declaración.
- "termMonths" son los meses que el dinero queda bloqueado, como 12 en un depósito a 12 meses, aunque se pueda cancelar antes con una penalización. Es null si se puede sacar en cualquier momento.
- "parameters" es solo para lo que cambia de una persona a otra. Una cantidad ("kind": "amount") se usa con { "parameter": "id" } en "min", en "max" o en el "from" de un tramo. Con uno de tipo "plan", el plan lo elijo yo: úsalo si depende de condiciones, como domiciliar la nómina, y no si basta con pagar una tarifa.
- Cada "id" es único, en minúsculas y con guiones, y empieza por el nombre del banco. Los nombres son cortos y en español.

Responde solo con el JSON del producto completo, en un único bloque de código, sin comentarios ni nada más.

JSON Schema:

\`\`\`json
${JSON.stringify(productJsonSchema)}
\`\`\``;
}
