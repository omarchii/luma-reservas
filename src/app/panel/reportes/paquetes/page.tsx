import { Suspense } from 'react';
import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { EsperaDePeriodo, LoDelPeriodo } from '@/components/panel/reportes/espera';
import { HuesosDeReporte } from '@/components/panel/reportes/huesos';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { studioDate } from '@/lib/booking/time';
import { permisosParaLeer } from '@/lib/equipo/sesion';
import { existeElMuestrario } from '@/lib/panel/muestrario';
import { botonDeBajar, enVerComo, veReporte } from '@/lib/panel/reportes/acceso';
import { clavePeriodo, leerPeriodo } from '@/lib/panel/reportes/direccion';
import type { Periodo } from '@/lib/reportes/periodo-fechas';
import { mesesDeReportes, paquetesDeReportes } from '@/lib/reportes/puerta';
import { requirePanelSession } from '@/lib/session';
import { leer } from '../leer';
import { CabezaDePaquetes, PaquetesReporteVista } from './paquetes-reporte-vista';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

async function ElReporte({ periodo, hoy, now }: { periodo: Periodo; hoy: string; now: Date }) {
  const reporte = await leer((e) => paquetesDeReportes(db, e, periodo, now), 'reportePaquetes');
  return <PaquetesReporteVista reporte={reporte} periodo={periodo} hoy={hoy} />;
}

/**
 * Reportes › Paquetes (spec 4b §7 y §9). El periodo va en la dirección; el que no se entiende abre este mes. Sin
 * `reportes.ver` o sin `alumnas.ver`, «Sin acceso». Lee y espera igual que Clases: los meses antes que el reporte, y con
 * otro periodo el de antes se queda hasta que llega el nuevo. Solo en pruebas, `&fallar=pagina` la truena, para `error.tsx`.
 */
export default async function ReportePaquetesPage({ searchParams }: Props) {
  const sesion = await requirePanelSession();
  const permisos = permisosParaLeer(sesion); // cada página verifica; el layout no basta
  if (!veReporte('paquetes', permisos)) return <NoAccess />;
  const sp = await searchParams;
  if (sp.fallar === 'pagina' && existeElMuestrario(process.env)) throw new Error('Prueba: Reportes no cargó.');
  const now = new Date();
  const hoy = studioDate(now);
  const periodo = leerPeriodo(sp, hoy);
  const meses = await leer((e) => mesesDeReportes(db, e, 'paquetes', now), 'mesesDeReportes');
  return (
    <EsperaDePeriodo parte="paquetes" periodo={periodo} hoy={hoy}>
      <AnchoPagina className="flex flex-col gap-6">
        <CabezaDePaquetes periodo={periodo} hoy={hoy} meses={meses} boton={botonDeBajar('paquetes', permisos, enVerComo(sesion))} />
        <LoDelPeriodo>
          <Suspense
            fallback={
              <div className="cargando-tarde">
                <HuesosDeReporte />
              </div>
            }
          >
            <ElReporte key={clavePeriodo(periodo)} periodo={periodo} hoy={hoy} now={now} />
          </Suspense>
        </LoDelPeriodo>
      </AnchoPagina>
    </EsperaDePeriodo>
  );
}
