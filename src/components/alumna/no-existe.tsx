import { aTextLink } from '@/components/alumna/text-link';
import { PaginaNoExiste } from '@/components/pagina-no-existe';

/**
 * La 404 de la app de las alumnas (D-60): al horario, o a Escríbenos. Sale en dos casos: una página suya que llama a
 * notFound() (src/app/alumna/not-found.tsx) y una dirección que no es de ninguna página (src/app/not-found.tsx, por la
 * dirección de la alumna). Aquí no se lee la sesión ni la base; a dónde lleva «Escríbenos» lo decide su ruta al tocarla.
 */
export function NoExisteAlumna() {
  return (
    <PaginaNoExiste ir="Ir al horario" tableta>
      {/* `<a>` y no `<Link>`: /escribenos es una ruta que manda a otro lado, no una página que se pueda adelantar. */}
      <a href="/escribenos" className={aTextLink}>
        <span>Escríbenos</span>
      </a>
    </PaginaNoExiste>
  );
}
