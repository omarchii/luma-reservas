import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { CabezaReporte } from '@/components/panel/reportes/cabeza';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { getBookingRules } from '@/lib/booking/rules';
import { studioDate } from '@/lib/booking/time';
import type { Equipo } from '@/lib/equipo/acceso';
import { permisosParaLeer, runEquipoRead } from '@/lib/equipo/sesion';
import { existeElMuestrario } from '@/lib/panel/muestrario';
import { leerPeriodo } from '@/lib/panel/reportes/direccion';
import { alumnasDeReportes, clasesDeReportes, paquetesDeReportes } from '@/lib/reportes/puerta';
import { requirePanelSession } from '@/lib/session';
import { PortadaVista, type Lectura } from './portada-vista';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * La portada de Reportes (spec 4b §8 y §9): una tarjeta por parte, cada una con su lectura. Sin `reportes.ver`, o sin poder
 * ver las clases ni las alumnas, «Sin acceso». Si una no carga, lo dice en su tarjeta y las otras siguen. Solo en pruebas,
 * `?fallar=` truena la página (`pagina`, para `error.tsx`) o una parte (`clases`, `alumnas` o `paquetes`).
 */
export default async function ReportesPage({ searchParams }: Props) {
  const permisos = permisosParaLeer(await requirePanelSession()); // cada página verifica; el layout no basta
  const [veClases, veAlumnas] = [permisos.has('clases.ver_todas'), permisos.has('alumnas.ver')];
  if (!permisos.has('reportes.ver') || !(veClases || veAlumnas)) return <NoAccess />;
  const fallar = existeElMuestrario(process.env) ? (await searchParams).fallar : undefined;
  if (fallar === 'pagina') throw new Error('Prueba: Reportes no cargó.');

  const parte = async <T,>(cual: string, nombre: string, fn: (e: Equipo) => Promise<T>): Promise<Lectura<T>> => {
    const r = await runEquipoRead(async (e) => {
      if (fallar === cual) throw new Error(`Prueba: ${cual} no cargó.`);
      return fn(e);
    }, nombre);
    return r.ok ? r.data : 'mal';
  };
  const now = new Date();
  const hoy = studioDate(now);
  const mes = leerPeriodo({}, hoy);
  // Una tras otra, no a la vez: cada reporte ya hace hasta tres consultas juntas (`LECTURAS_A_LA_VEZ`), y los tres tomarían
  // nueve de las diez conexiones de toda la app; una reserva esperaría. En fila tardan unos 0.35 s con 50,000 reservas.
  const clases = veClases ? await parte('clases', 'reporteClases', (e) => clasesDeReportes(db, e, mes, now)) : undefined;
  const alumnas = veAlumnas ? await parte('alumnas', 'reporteAlumnas', (e) => alumnasDeReportes(db, e, now)) : undefined;
  const paquetes = veAlumnas
    ? await parte('paquetes', 'reportePaquetes', async (e) => ({ ...(await paquetesDeReportes(db, e, mes, now)), renuevaDias: (await getBookingRules(db)).renuevaDias }))
    : undefined;
  return (
    <AnchoPagina className="flex flex-col gap-6">
      <CabezaReporte titulo="Reportes" portada />
      <PortadaVista hoy={hoy} mes={mes} clases={clases} alumnas={alumnas} paquetes={paquetes} />
    </AnchoPagina>
  );
}
