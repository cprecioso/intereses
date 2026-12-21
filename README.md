# Intereses

**[Abrir la aplicación](https://intereses-zeta.vercel.app)**

Compara cuentas remuneradas y depósitos a plazo: calcula lo que rinde cada uno en un año, después de impuestos y comisiones, los ordena y reparte tu dinero entre ellos, de mejor a peor.

Todo ocurre en el navegador: los datos se guardan en él, con IndexedDB, y la aplicación no los envía a ningún sitio.

## Uso

Con [mise](https://mise.jdx.dev), que instala Node y pnpm y ejecuta los scripts de `package.json`:

```sh
mise trust && mise install
mise deps          # instala las dependencias
mise run dev       # desarrollo, en http://localhost:3000
mise run test      # tests
mise run build     # comprueba los tipos y genera .output/public/
mise run preview   # sirve el build
mise run lint      # oxlint, con las reglas de React y de React Compiler
mise run format    # da formato con Prettier
mise run check     # lint y formato, sin cambiar nada
```

La versión de Node está en `.node-version`, que usan mise y GitHub Actions. Vercel no lee ese archivo, sino `engines.node` en `package.json`: cambia los dos a la vez. La de pnpm está en `packageManager`, en `package.json`.

En cada pull request y en `main`, GitHub Actions comprueba el lint, el formato, los tipos, los tests y el build. React Compiler solo se usa para el lint, no en el build.

Cada push a `main` se publica en Vercel.

## Página

No hay `index.html`: la página entera es un componente de React, `src/Document.tsx`. El build la genera una sola vez con [Nitro](https://nitro.build), así que lo que se publica son archivos estáticos, sin servidor. Con `mise run dev`, Nitro la genera en cada petición.

Los datos solo están en el navegador, así que el HTML lleva la página sin ellos y sin ninguna cifra (`src/Loading.tsx`). Al abrirla, React la hidrata, lee los datos guardados y muestra la aplicación.

## Código

- `src/entry-server.tsx` y `src/entry-client.tsx`: generan el HTML y lo hidratan.
- `src/Page.tsx`: carga los datos guardados y elige qué mostrar.
- `src/calc.ts`: el cálculo, en funciones puras.
- `src/initialProducts.ts`: la lista inicial de productos.
- `src/numbers.ts`: lectura y formato de números en español.
- `src/productForm.ts`: validación del editor.
- `src/store.ts`: los datos guardados en IndexedDB, con [TanStack DB](https://tanstack.com/db).
- El resto son componentes de React.

## Cómo se calcula

- **TAE final**: rentabilidad neta de un producto si recibe todo el dinero que admite (el total o su máximo, lo que sea menor). Decide el orden; los empates siguen el orden de la lista. Si no has escrito el total, supone que llenas cada producto hasta su máximo.
- **Impuestos**: el mismo tipo para todos. En cada producto se pagan una vez al año o en cada pago de intereses, antes de capitalizar.
- **Interés neto**: se calcula con el dinero que recibe de verdad cada producto y la comisión entera. Un producto sin dinero no cuesta nada.

## Datos guardados

- Se guardan los productos, el dinero total y los impuestos. Cada navegador tiene los suyos, y se pierden si borras los datos del sitio.
- Con el primer cambio, la aplicación pide al navegador que no los borre si le falta espacio.
- Si había datos de la primera versión, que usaba `localStorage`, se importan una vez.
- Si los datos no se pueden leer, la aplicación avisa y no los toca. Si un cambio no se puede guardar, avisa y lo deshace.
