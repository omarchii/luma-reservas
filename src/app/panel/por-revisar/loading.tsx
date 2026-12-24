import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { Forma } from '@/components/panel/forma';
import { COLUMNA_POR_REVISAR, TituloPorRevisar } from './vista';

/** Cargando con la forma de lo que viene (respuesta del usuario 3; como Ajustes › Políticas): el título y tres tarjetas. */
export default function CargandoPorRevisar() {
  return (
    <AnchoPagina className="cargando-tarde">
      <div className={`flex flex-col gap-4 lg:gap-6 ${COLUMNA_POR_REVISAR}`}>
        <TituloPorRevisar />
        <Forma alto={220} renglones={3} />
      </div>
    </AnchoPagina>
  );
}
