import icon from "./icon.svg?no-inline";
import { Page } from "./Page";

interface Props {
  stylesheets?: { href: string }[];
}

export function Document({ stylesheets = [] }: Props) {
  return (
    <html lang="es-ES">
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light dark" />
        <meta
          name="description"
          content="Calcula cómo repartir tu dinero entre cuentas remuneradas y depósitos para ganar lo máximo en un año, después de impuestos y comisiones."
        />
        <link rel="canonical" href="https://intereses.precioso.tech/" />
        <link rel="icon" href={icon} />
        <title>Intereses</title>
        {stylesheets.map((attributes) => (
          <link key={attributes.href} rel="stylesheet" precedence="default" {...attributes} />
        ))}
      </head>
      <body>
        <Page />
      </body>
    </html>
  );
}
