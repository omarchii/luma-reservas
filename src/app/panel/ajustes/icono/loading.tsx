import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { PageHead } from '@/components/kit/page-head';
import { Forma } from '@/components/panel/forma';

/** Cargando con la forma de lo que viene (carga3(2), p3-linea.js:51): el título, que el dibujo deja, y las dos piezas. */
export default function CargandoIcono() {
  return (
    <AnchoPagina className="cargando-tarde flex flex-col gap-4 lg:gap-6">
      <PageHead eyebrow="Ajustes" eyebrowPhoneOnly title="Ícono de la app" />
      <Forma alto={220} renglones={2} />
    </AnchoPagina>
  );
}
