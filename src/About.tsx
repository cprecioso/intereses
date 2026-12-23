import { TAX_RATE } from "./calc";
import { formatNumber } from "./numbers";

export function About() {
  return (
    <section id="como-funciona" className="about" aria-labelledby="about-title">
      <h2 id="about-title">Cómo funciona</h2>
      <p className="solver">
        <strong>El reparto no sale de ordenar los productos por interés: lo busca un «solver»,</strong> el mismo tipo de
        programa que se usa para planificar rutas u horarios. Tiene en cuenta todas las combinaciones válidas y
        garantiza la que más gana con los datos y las reglas de abajo. Por ejemplo, con 1.000&nbsp;€, una cuenta al
        3&nbsp;% que cobra 20&nbsp;€ al año da menos que una al 2&nbsp;% sin comisión.
      </p>
      <div>
        <h3>De dónde salen los datos</h3>
        <p>
          La lista de productos está hecha a mano y no se actualiza sola. Puede estar anticuada: comprueba los intereses
          con cada banco.
        </p>
        <p>
          Puedes editar, añadir o desactivar productos. Algunos datos dependen de ti y empiezan en blanco. Usar la lista
          de la app reemplaza la tuya, pero no cambia esos datos ni lo que has desactivado.
        </p>
        <p>Tu lista se guarda con tu primer cambio. Si la de la app cambia después, un aviso te deja usarla.</p>
      </div>
      <div>
        <h3>Qué calcula</h3>
        <p>El reparto que más gana entre los productos activados, según:</p>
        <ul>
          <li>TAE neta: el porcentaje que ganas en un año, después de impuestos y antes de comisiones.</li>
          <li>Comisiones: la de un plan se paga una vez, y solo si recibe dinero.</li>
          <li>Planes: uno por proveedor como mucho.</li>
          <li>Mínimos y máximos: cada cuenta recibe una cantidad entre los dos, o nada.</li>
          <li>Tramos: partes del dinero con distinto interés, que se llenan en orden.</li>
        </ul>
        <p>
          Por eso no siempre conviene el interés más alto: quizá no compense su comisión, su mínimo o llenar antes
          tramos peores.
        </p>
      </div>
      <div>
        <h3>Qué da por hecho</h3>
        <ul>
          <li>
            Pagas un {formatNumber(TAX_RATE * 100)}&nbsp;% de impuestos. Si ganas más de 6.000&nbsp;€ al año con tus
            ahorros, pagas más.
          </li>
          <li>Los intereses no cambian en todo el año.</li>
          <li>Pones todo el dinero el primer día y no lo sacas.</li>
          <li>Cuando acaba un depósito, lo renuevas al mismo interés.</li>
          <li>
            Los intereses se quedan en la cuenta y dan más intereses, salvo lo que pasa del máximo. Por eso una cuenta
            llena gana algo menos que su TAE neta, y a veces conviene no llenarla del todo.
          </li>
        </ul>
      </div>
      <div>
        <h3>Qué no tiene en cuenta</h3>
        <ul>
          <li>Que un depósito bloquea tu dinero, salvo que lo desactives por su plazo.</li>
          <li>Otras condiciones de cada banco.</li>
          <li>Que el fondo de garantía cubre 100.000&nbsp;€ por banco.</li>
        </ul>
        <p>Es una calculadora, no asesoramiento financiero.</p>
        <h3>Privacidad</h3>
        <p>
          Lo que escribes se guarda solo en este navegador y no se envía a nadie, salvo los productos que sugieras en
          GitHub. Si borras los datos del sitio, lo pierdes. El código es abierto y{" "}
          <a href="https://github.com/cprecioso/intereses" target="_blank" rel="noopener noreferrer">
            está en GitHub
          </a>
          .
        </p>
        <p>
          Si tu navegador tiene un asistente de IA compatible con WebMCP, puede consultar tus productos y tu reparto,
          cambiar el dinero total, activar o desactivar productos, también por su plazo, y proponerte cambios en ellos.
          Lo que consulta les llega al asistente y a la empresa que lo ofrece.
        </p>
      </div>
    </section>
  );
}
