import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { CabezaReporte } from '@/components/panel/reportes/cabeza';
import { HuesosDePortada } from './portada-vista';

/** Al entrar a Reportes: su cabeza y los huesos de sus tres tarjetas (`carga`, rep-r-3.js). */
export default function CargandoReportes() {
  return (
    <AnchoPagina className="cargando-tarde flex flex-col gap-6">
      <CabezaReporte titulo="Reportes" portada />
      <HuesosDePortada />
    </AnchoPagina>
  );
}
