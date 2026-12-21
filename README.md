# Intereses

**[Abrir la aplicación](https://intereses-zeta.vercel.app)**

Compara cuentas remuneradas y depósitos a plazo: calcula lo que rinde cada uno en un año, después de impuestos y comisiones, y reparte tu dinero entre ellos de la forma que da más interés.

Todo ocurre en el navegador: los datos se guardan en él, con IndexedDB, y la aplicación no los envía a ningún sitio.

## Uso

Con [mise](https://mise.jdx.dev), que instala Node, pnpm y las dependencias, y ejecuta los scripts de `package.json`:

```sh
mise trust
mise run dev    # desarrollo, en http://localhost:5173
mise tasks      # lista el resto de tareas
```

En cada pull request y en `main`, GitHub Actions comprueba el lint, el formato, los tipos, los tests y el build. [React Compiler](https://react.dev/learn/react-compiler) se usa en el lint, en desarrollo y en el build.

Cada push a `main` se publica en Vercel.

## Código

- `src/calc.ts`: el cálculo de cada producto y del conjunto, en funciones puras.
- `src/allocate.ts`: el reparto del dinero, con [YALPS](https://github.com/Ivordir/YALPS).
- `src/initialProducts.ts`: la lista inicial de productos.
- `src/numbers.ts`: lectura y formato de números en español.
- `src/productForm.ts`: validación del editor.
- `src/store.ts`: los datos guardados en IndexedDB, con [TanStack DB](https://tanstack.com/db).
- El resto son componentes de React.

## Cómo se calcula

- **TAE tras impuestos**: rentabilidad de un producto después de impuestos, sin descontar la comisión. Decide el orden de la tabla; los empates siguen el orden de la lista.
- **Impuestos**: el mismo tipo para todos. En cada producto se pagan una vez al año o en cada pago de intereses, antes de capitalizar.
- **Interés neto**: lo que da el dinero que recibe cada producto, después de impuestos y de la comisión entera. Un producto sin dinero no cuesta nada.
- **Reparto**: el que da más interés neto en total entre los productos activados. Pagar o no cada comisión es una decisión de sí o no, así que se resuelve como un problema de programación lineal entera mixta. Solo queda dinero sin repartir si ningún producto mejora el resultado. Si hay varios repartos igual de buenos, se prescinde de los productos que están más abajo en la lista.

## Datos guardados

- Se guardan los productos, el dinero total y los impuestos. Cada navegador tiene los suyos, y se pierden si borras los datos del sitio.
- Con el primer cambio, la aplicación pide al navegador que no los borre si le falta espacio.
- Si había datos de la primera versión, que usaba `localStorage`, se importan una vez.
- Si los datos no se pueden leer, la aplicación avisa y no los toca. Si un cambio no se puede guardar, avisa y lo deshace.
