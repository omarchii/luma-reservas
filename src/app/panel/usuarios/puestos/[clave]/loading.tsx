import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { Forma } from '@/components/panel/forma';

/** Cargando con la forma de la página del puesto: el título, el nombre y los grupos (spec 3, «Cargando»). */
export default function CargandoPuesto() {
  return (
    <AnchoPagina className="cargando-tarde flex flex-col gap-6">
      <Forma alto={44} renglones={1} className="max-w-[20rem]" />
      <Forma alto={64} renglones={1} />
      <Forma alto={58} renglones={6} />
    </AnchoPagina>
  );
}
