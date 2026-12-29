import { Suspense } from 'react';
import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { EsperaDePeriodo, LoDelPeriodo } from '@/components/panel/reportes/espera';
import { HuesosDeReporte } from '@/components/panel/reportes/huesos';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { studioDate } from '@/lib/booking/time';
import { permisosParaLeer } from '@/lib/equipo/sesion';
import { existeElMuestrario } from '@/lib/panel/muestrario';
import { veReporte } from '@/lib/panel/reportes/acceso';
import { clavePeriodo, leerPeriodo } from '@/lib/panel/reportes/direccion';
import type { Periodo } from '@/lib/reportes/periodo-fechas';
import { clasesDeReportes, mesesDeReportes } from '@/lib/reportes/puerta';
import { requirePanelSession } from '@/lib/session';
import { leer } from '../leer';
import { CabezaDeClases, ClasesVista } from './clases-vista';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

async function ElReporte({ periodo, hoy, now }: { periodo: Periodo; hoy: string; now: Date }) {
  const reporte = await leer((e) => clasesDeReportes(db, e, periodo, now), 'reporteClases');
  return <ClasesVista reporte={reporte} periodo={periodo} hoy={hoy} />;
}

/**
 * Reportes › Clases (spec 4b §5 y §9). El periodo va en la dirección; el que no se entiende abre este mes. Sin
 * `reportes.ver` o sin `clases.ver_todas`, «Sin acceso». Los meses van antes que el reporte, no a la vez: así esta pantalla
 * nunca pasa de las tres lecturas que se permite cada reporte. Los huesos, solo al entrar: con otro periodo, el de antes se
 * queda a la vista hasta que llega el nuevo (`EsperaDePeriodo`; por eso el `Suspense` va sin `key`) y ese entra (la `key`).
 * Solo en pruebas, `&fallar=pagina` la truena, para `error.tsx`.
 */
export default async function ReporteClasesPage({ searchParams }: Props) {
  const permisos = permisosParaLeer(await requirePanelSession()); // cada página verifica; el layout no basta
  if (!veReporte('clases', permisos)) return <NoAccess />;
  const sp = await searchParams;
  if (sp.fallar === 'pagina' && existeElMuestrario(process.env)) throw new Error('Prueba: Reportes no cargó.');
  const now = new Date();
  const hoy = studioDate(now);
  const periodo = leerPeriodo(sp, hoy);
  const meses = await leer((e) => mesesDeReportes(db, e, 'clases', now), 'mesesDeReportes');
  return (
    <EsperaDePeriodo parte="clases" periodo={periodo} hoy={hoy}>
      <AnchoPagina className="flex flex-col gap-6">
        <CabezaDeClases periodo={periodo} hoy={hoy} meses={meses} />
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
