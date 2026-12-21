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
        <meta name="description" content="Compara depósitos y cuentas remuneradas y reparte tu dinero entre ellos." />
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
