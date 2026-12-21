import { Page } from "./Page";

interface Props {
  /** Only the server knows them. In the browser, React keeps the ones that are already in the page. */
  stylesheets?: { href: string }[];
}

/** The whole page, from `<html>` down. */
export function Document({ stylesheets = [] }: Props) {
  return (
    <html lang="es-ES">
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light dark" />
        <meta name="description" content="Compara depósitos y cuentas remuneradas y reparte tu dinero entre ellos." />
        <link
          rel="icon"
          href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><path fill='%230e6f5c' d='M1 2h5v12H1zM6 6h5v8H6zM11 10h4v4h-4z'/></svg>"
        />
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
