import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { PageHead } from '@/components/kit/page-head';
import { Forma } from '@/components/panel/forma';
import { COLUMNA_TABLETA } from './columna';

/** Cargando con la forma de lo que viene (`carga3(4)`, p3-linea.js:51): el título y cuatro tarjetas. */
export default function CargandoPoliticas() {
  return (
    <AnchoPagina className="cargando-tarde flex flex-col gap-4 lg:gap-6">
      <PageHead eyebrow="Ajustes" eyebrowPhoneOnly title="Políticas" className={COLUMNA_TABLETA} />
      <Forma alto={120} renglones={4} />
    </AnchoPagina>
  );
}
