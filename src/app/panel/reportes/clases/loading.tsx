import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { CabezaCargando } from '@/components/panel/reportes/escoger-periodo';
import { HuesosDeReporte } from '@/components/panel/reportes/huesos';

/** Al entrar a Reportes › Clases: su cabeza, con el periodo de la dirección, y los huesos (`carga-clases`, rep-r-3.js). */
export default function CargandoClases() {
  return (
    <AnchoPagina className="cargando-tarde flex flex-col gap-6">
      <CabezaCargando titulo="Clases" parte="clases" />
      <HuesosDeReporte />
    </AnchoPagina>
  );
}
