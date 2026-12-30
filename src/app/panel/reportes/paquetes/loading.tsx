import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { CabezaCargando } from '@/components/panel/reportes/escoger-periodo';
import { HuesosDeReporte } from '@/components/panel/reportes/huesos';

/** Al entrar a Reportes › Paquetes: su cabeza, con el periodo de la dirección, y los huesos (`cargando`, rep-r-3.js). */
export default function CargandoPaquetes() {
  return (
    <AnchoPagina className="cargando-tarde flex flex-col gap-6">
      <CabezaCargando titulo="Paquetes" parte="paquetes" />
      <HuesosDeReporte />
    </AnchoPagina>
  );
}
