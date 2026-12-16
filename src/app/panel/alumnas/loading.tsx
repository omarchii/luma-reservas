import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { BuscadorQuieto, CABEZA, FormaDeLista, TituloDeLista } from './forma-lista';

/**
 * Al entrar a Alumnas, mientras llega la lista (`p.lista.que=carga`, p2-linea.js:76-80): la cabeza, con «El estudio» (aún no
 * se sabe cuántas hay) y en computadora el buscador, y cinco renglones con su forma. «Alumna nueva» no sale: aquí no se
 * saben los permisos (sale en cuanto llega la lista). Sin texto a la vista: «Cargando a las alumnas» va para el lector.
 */
export default function CargandoAlumnas() {
  return (
    <AnchoPagina>
      <section aria-label="Alumnas" className="cargando-tarde @container/lista flex min-w-0 flex-col gap-4 lg:gap-6">
        <header className={CABEZA}>
          <TituloDeLista antetitulo="El estudio" />
          <BuscadorQuieto />
        </header>
        <FormaDeLista />
      </section>
    </AnchoPagina>
  );
}
