import { aTextLink } from '@/components/alumna/text-link';
import { PaginaNoExiste } from '@/components/pagina-no-existe';

/**
 * La 404 de la app de las alumnas (D-60): al horario, o a Escríbenos. Next manda este archivo con cada página de la
 * alumna: aquí no se lee la sesión ni la base; a dónde lleva «Escríbenos» lo decide su ruta al tocarla.
 */
export default function NotFoundAlumna() {
  return (
    <PaginaNoExiste ir="Ir al horario">
      {/* `<a>` y no `<Link>`: /escribenos es una ruta que manda a otro lado, no una página que se pueda adelantar. */}
      <a href="/escribenos" className={aTextLink}>
        <span>Escríbenos</span>
      </a>
    </PaginaNoExiste>
  );
}
