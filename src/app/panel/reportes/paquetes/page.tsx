import { Suspense } from 'react';
import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { HuesosDeReporte } from '@/components/panel/reportes/huesos';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { studioDate } from '@/lib/booking/time';
import type { Equipo } from '@/lib/equipo/acceso';
import { permisosParaLeer, runEquipoRead } from '@/lib/equipo/sesion';
import { existeElMuestrario } from '@/lib/panel/muestrario';
import { veReporte } from '@/lib/panel/reportes/acceso';
import { leerPeriodo } from '@/lib/panel/reportes/direccion';
import type { Periodo } from '@/lib/reportes/periodo-fechas';
import { mesesDeReportes, paquetesDeReportes } from '@/lib/reportes/puerta';
import { requirePanelSession } from '@/lib/session';
import { CabezaDePaquetes, PaquetesReporteVista } from './paquetes-reporte-vista';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Lee por la puerta. Si no se pudo, truena: lo pinta `error.tsx`. */
async function leer<T>(fn: (e: Equipo) => Promise<T>, nombre: string): Promise<T> {
  const r = await runEquipoRead(fn, nombre);
  if (!r.ok) throw new Error(r.message);
  return r.data;
}

async function ElReporte({ periodo, hoy, now }: { periodo: Periodo; hoy: string; now: Date }) {
  const reporte = await leer((e) => paquetesDeReportes(db, e, periodo, now), 'reportePaquetes');
  return <PaquetesReporteVista reporte={reporte} periodo={periodo} hoy={hoy} />;
}

/**
 * Reportes › Paquetes (spec 4b §7 y §9). El periodo va en la dirección; el que no se entiende abre este mes. Sin
 * `reportes.ver` o sin `alumnas.ver`, «Sin acceso». Lee y espera igual que Clases: los meses antes que el reporte, y con
 * otro periodo lo de abajo vuelve a salir con sus huesos. Solo en pruebas, `&fallar=pagina` la truena, para `error.tsx`.
 */
export default async function ReportePaquetesPage({ searchParams }: Props) {
  const permisos = permisosParaLeer(await requirePanelSession()); // cada página verifica; el layout no basta
  if (!veReporte('paquetes', permisos)) return <NoAccess />;
  const sp = await searchParams;
  if (sp.fallar === 'pagina' && existeElMuestrario(process.env)) throw new Error('Prueba: Reportes no cargó.');
  const now = new Date();
  const hoy = studioDate(now);
  const periodo = leerPeriodo(sp, hoy);
  const meses = await leer((e) => mesesDeReportes(db, e, 'paquetes', now), 'mesesDeReportes');
  return (
    <AnchoPagina className="flex flex-col gap-6">
      <CabezaDePaquetes periodo={periodo} hoy={hoy} meses={meses} />
      <Suspense
        key={`${periodo.tipo} ${periodo.desde} ${periodo.fin}`}
        fallback={
          <div className="cargando-tarde">
            <HuesosDeReporte />
          </div>
        }
      >
        <ElReporte periodo={periodo} hoy={hoy} now={now} />
      </Suspense>
    </AnchoPagina>
  );
}
