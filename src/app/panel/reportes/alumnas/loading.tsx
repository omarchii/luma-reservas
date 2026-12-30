import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { BajarCargando } from '@/components/panel/reportes/bajar-excel';
import { HuesosDeReporte } from '@/components/panel/reportes/huesos';
import { studioDate } from '@/lib/booking/time';
import { CabezaDeAlumnas } from './alumnas-reporte-vista';

/** Al entrar a Reportes › Alumnas: su cabeza de verdad y los huesos (`cargando`, rep-r-3.js). */
export default function CargandoAlumnas() {
  return (
    <AnchoPagina className="cargando-tarde flex flex-col gap-6">
      <CabezaDeAlumnas hoy={studioDate(new Date())}>
        <BajarCargando parte="alumnas" />
      </CabezaDeAlumnas>
      <HuesosDeReporte />
    </AnchoPagina>
  );
}
