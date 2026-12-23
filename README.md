# Intereses

**[Abrir la aplicación](https://intereses.precioso.tech)**

Compara cuentas remuneradas y depósitos a plazo: calcula lo que rinde cada uno en un año, después de impuestos y comisiones, y reparte tu dinero entre ellos de la forma que da más interés.

Todo ocurre en el navegador: los datos se guardan en él, con `localStorage`, y la aplicación no los envía a ningún sitio. Solo si sugieres un producto tuyo para la lista de la app, su definición va en el enlace que abre el issue en GitHub. Si usas en la página un asistente de IA compatible con WebMCP, lo que consulta les llega a él y a su proveedor.

## Uso

Con [mise](https://mise.jdx.dev), que instala Node, pnpm y las dependencias, y ejecuta los scripts de `package.json`:

```sh
mise trust
mise run dev    # desarrollo, en http://localhost:3000
mise tasks      # lista el resto de tareas
```

En cada pull request y en `main`, GitHub Actions comprueba el lint, el formato, los tipos y el build. [React Compiler](https://react.dev/learn/react-compiler) se usa en el lint, en desarrollo y en el build.

El gráfico está hecho con [TanStack Charts](https://tanstack.com/charts).

Cada push a `main` se publica en Vercel.

## Productos

Un producto es una cuenta (o un depósito), o un proveedor con planes. De cada proveedor se usa un plan como mucho, y dentro del plan, las cuentas que convengan. El formato exacto está en [`src/schemas.ts`](src/schemas.ts), y la lista de la app, en [`src/initialProducts.json`](src/initialProducts.json).

- El interés puede ser uno solo o por tramos, como los de un impuesto: cada tipo se aplica solo al dinero de su tramo. Si un parámetro hace que un tramo empiece a la vez que uno anterior, o antes, el anterior acaba ahí o se queda vacío.
- La comisión puede ser de una cuenta o de un plan. La de un plan se paga una vez, tenga las cuentas que tenga.
- Una cuenta puede tener un mínimo y un máximo.
- `termMonths` son los meses que una cuenta bloquea el dinero, o `null` si se puede sacar en cualquier momento. Encima de la tabla puedes desactivar las que lo bloquean 1, 3, 6 o 12 meses o más. Eso no cambia las que has desactivado una a una.
- Lo que depende de cada persona es un parámetro del producto (`parameters`), y se rellena en la tabla. Puede ser una cantidad (`"kind": "amount"`), que se usa con `{ "parameter": "id" }` en lugar del número de un mínimo, un máximo o el inicio de un tramo, o el plan de un proveedor (`"kind": "plan"`), que entonces lo eliges tú y no la aplicación. No tienen valor por defecto: mientras falta uno, las cuentas que lo necesitan no reciben dinero.

Un producto se edita de tres formas, y al cambiar de una a otra se conserva lo que llevas:

- **Formulario**: cambia los valores. No puede cambiar la estructura: añadir o quitar planes, cuentas de un plan, tramos o parámetros.
- **JSON**: lo cambia todo. El editor, [CodeMirror](https://codemirror.net), marca los errores y sugiere las claves y los valores del JSON Schema. Solo se carga al abrirlo.
- **IA**: da un prompt para copiarlo en cualquier asistente, con las reglas, el JSON Schema y, si el producto ya existe, su definición. No lleva el dinero ni lo que has escrito en la tabla. La respuesta se pega ahí y se revisa en el JSON antes de guardarla. El prompt está en [`src/aiPrompt.ts`](src/aiPrompt.ts).

## Asistentes de IA

En los navegadores con [WebMCP](https://webmachinelearning.github.io/webmcp/), que aún es un borrador, el asistente puede consultar los productos y el reparto, cambiar el dinero total, activar o desactivar productos, uno a uno o por su plazo, y proponer productos y planes, que solo se guardan si lo confirmas. Las herramientas están en [`src/tools.ts`](src/tools.ts).

## Cómo se calcula

- **TAE neta**: rentabilidad de un producto después de impuestos, sin descontar la comisión, mientras el dinero y sus intereses no pasen del máximo. Decide el orden de la tabla, en la que cada cuenta es una fila, sea o no de un plan. Si una fila tiene debajo opciones o tramos, solo se muestra la de cada uno, y para el orden cuenta la de la opción elegida o, con tramos, la media del dinero que recibe la cuenta o, si no recibe, la de su máximo. Las cuentas a las que les falta un dato para saberla van primero, y los empates siguen el orden de la lista. Si el plan lo eliges tú, el proveedor es una sola fila hasta que lo elijas, y después solo salen las cuentas de ese plan.
- **Impuestos**: siempre el 19 %, que es lo que pagan los primeros 6.000 € de rentas del ahorro al año en España ([artículos 66 y 76 de la Ley del IRPF](https://www.boe.es/buscar/act.php?id=BOE-A-2006-20764#a66)). El resto paga más, y no se tiene en cuenta. En cada producto se pagan una vez al año o en cada pago de intereses, antes de capitalizar.
- **Interés neto**: lo que da el dinero después de impuestos, calculado pago a pago. Los intereses se quedan en la cuenta: pueden pasar al tramo siguiente, y lo que pasa del máximo no da más. Por eso una cuenta llena gana algo menos que su TAE neta. En cada fila es antes de comisiones, porque la de un plan es de todas sus cuentas; el total las descuenta enteras, una vez cada una. Un producto sin dinero no cuesta nada.
- **Reparto**: el que da más interés neto en total entre los productos activados. Elegir plan, pagar una comisión, llegar a un mínimo o llenar un tramo para pasar al siguiente son decisiones de sí o no, así que no basta con llenar los productos por orden de interés: se resuelve como un problema de programación lineal entera mixta, con el solver [YALPS](https://github.com/IanManske/YALPS), en un Web Worker para no bloquear la página. Para eso, el interés de cada cuenta se aproxima con rectas que se desvían un céntimo al año como mucho. Solo queda dinero sin repartir si ningún producto mejora el resultado. Si hay varios repartos igual de buenos, se prescinde de los productos que están más abajo en la lista.

## Datos guardados

- Se guardan los productos, qué cuentas has desactivado (todas empiezan activadas), el plazo a partir del que se desactivan, los valores de los parámetros y el dinero total. Cada navegador tiene los suyos, y se pierden si borras los datos del sitio.
- También se guarda de qué versión de la lista de la app vienen los productos, con un hash de su contenido. Si esa lista cambia, la aplicación avisa y deja usarla o descartar el aviso hasta el próximo cambio. En las listas guardadas antes de que existiera el hash, avisa si son distintas de esa.
- Con el primer cambio, la aplicación pide al navegador que no los borre si le falta espacio.
- Si el navegador no permite guardarlos, la aplicación avisa y funciona igual, pero los cambios se pierden al cerrar la página.
- Se guardan con un número de versión, y la aplicación convierte los de versiones anteriores. Las listas de antes de que hubiera planes siguen sin agrupar, y las de antes de que hubiera parámetros conservan sus números, hasta que eliges «Usar la lista de la app». Hacerlo reemplaza los productos, pero no borra los valores que has escrito en la tabla ni activa lo que has desactivado. Si no puede leerlos, porque están dañados o son de una versión más nueva, avisa y no los reemplaza. A los depósitos guardados de antes de que hubiera plazos se les pone el que dice su nombre.
