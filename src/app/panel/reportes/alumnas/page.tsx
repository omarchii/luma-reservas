import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { studioDate } from '@/lib/booking/time';
import { permisosParaLeer, runEquipoRead } from '@/lib/equipo/sesion';
import { existeElMuestrario } from '@/lib/panel/muestrario';
import { veReporte } from '@/lib/panel/reportes/acceso';
import { alumnasDeReportes } from '@/lib/reportes/puerta';
import { requirePanelSession } from '@/lib/session';
import { AlumnasReporteVista, CabezaDeAlumnas } from './alumnas-reporte-vista';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * Reportes › Alumnas (spec 4b §6 y §9): de hoy, sin periodo. Sin `reportes.ver` o sin `alumnas.ver`, «Sin acceso». Si no se
 * pudo leer, truena y lo pinta `error.tsx`. Solo en pruebas, `?fallar=pagina` la truena.
 */
export default async function ReporteAlumnasPage({ searchParams }: Props) {
  const permisos = permisosParaLeer(await requirePanelSession()); // cada página verifica; el layout no basta
  if (!veReporte('alumnas', permisos)) return <NoAccess />;
  if ((await searchParams).fallar === 'pagina' && existeElMuestrario(process.env)) throw new Error('Prueba: Reportes no cargó.');
  const now = new Date();
  const r = await runEquipoRead((e) => alumnasDeReportes(db, e, now), 'reporteAlumnas');
  if (!r.ok) throw new Error(r.message);
  const hoy = studioDate(now);
  return (
    <AnchoPagina className="flex flex-col gap-6">
      <CabezaDeAlumnas hoy={hoy} />
      <AlumnasReporteVista reporte={r.data} hoy={hoy} />
    </AnchoPagina>
  );
}
