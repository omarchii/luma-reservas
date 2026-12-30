import type { DbOrTx } from '@/db';
import { listRecentAudit, logAudit } from '@/lib/audit';
import { addDays, daysBetween, studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import { longDateShort } from '@/lib/dates';
import { puede, type Equipo } from '@/lib/equipo/acceso';
import { nombrePeriodo, periodoEnLista } from '@/lib/panel/reportes/textos';
import { plural } from '@/lib/text';
import type { Archivo, Pedido } from './exportar';
import { periodoDe, type Periodo } from './periodo-fechas';

/*
 * El rastro de «Bajar a Excel» (spec de reportes, §10.3): el renglón de la bitácora y las últimas veces, para la hoja de
 * «Bajar todo». El archivo va en `entityId`, y su periodo en `fields`: el tipo, su primer día y su último día completo.
 */

const NOMBRE: Record<Archivo, string> = { clases: 'Clases', alumnas: 'Alumnas', paquetes: 'Paquetes', todo: 'Todos los datos' };
const CUANTAS = 5;

/** «Clases, marzo», «Clases, 1 a 7 mar»: siempre por sus fechas, también si iba en curso. El año, solo si no es el de `hoy`. */
function queBajo(archivo: Archivo, periodo: Periodo | null | undefined, hoy: string): string {
  if (!periodo) return NOMBRE[archivo];
  const p = { ...periodo, enCurso: false };
  return `${NOMBRE[archivo]}, ${p.tipo === 'mes' ? periodoEnLista(p, hoy) : nombrePeriodo(p, hoy)}`;
}

/** Sin nombres de alumnas: solo cuántas van en «Bajar todo». */
export async function anotarBajada(db: DbOrTx, actorId: string, { archivo, periodo }: Pedido, alumnas = 0): Promise<void> {
  await logAudit(db, {
    actorId,
    action: 'exportacion.bajar',
    entity: 'exportacion',
    entityId: archivo,
    // Sin un hoy, el año se dice siempre.
    summary: `Bajó a Excel ${archivo === 'todo' ? `todos los datos: ${plural(alumnas, 'alumna', 'alumnas')}` : queBajo(archivo, periodo, '')}`,
    fields: periodo && [periodo.tipo, periodo.desde, periodo.fin],
  });
}

/** El periodo que guardó `anotarBajada`, ya terminado. */
function periodoGuardado(fields: string[] | null): Periodo | null {
  if (!fields) return null;
  const [tipo, desde, hasta] = fields as [Periodo['tipo'], string, string];
  return periodoDe(tipo === 'fechas' ? { tipo, desde, hasta } : { tipo, dia: desde }, addDays(hasta, 1));
}

/** «Hoy, 11:05 AM», «Ayer, 6:40 PM», «3 de marzo» (con su año si no es el de hoy). */
function cuandoBajo(at: Date, now: Date): string {
  const hace = daysBetween(studioDate(at), studioDate(now));
  return hace > 1 ? longDateShort(at, now) : `${hace === 1 ? 'Ayer' : 'Hoy'}, ${timeLabel(studioTime(at))}`;
}

/** `quien`: null si su cuenta ya no existe. `foto`: la llave, como en `listRecentAudit`. */
export type Bajada = { id: string; quien: string | null; foto: string | null; que: string; cuando: string };

/** Las últimas cinco, de la más nueva a la más vieja, con el mismo filtro que `listRecentAudit`. */
export async function ultimasBajadas(db: DbOrTx, e: Equipo, now: Date): Promise<Bajada[]> {
  for (const permiso of ['reportes.ver', 'reportes.exportar', 'clases.ver_todas', 'alumnas.ver'] as const) puede(e, permiso);
  const filas = await listRecentAudit(db, CUANTAS, { entities: ['exportacion'] });
  const hoy = studioDate(now);
  return filas.map((f) => ({
    id: f.id,
    quien: f.actorName,
    foto: f.actorPhotoKey,
    que: queBajo(f.entityId as Archivo, periodoGuardado(f.fields), hoy),
    cuando: cuandoBajo(f.createdAt, now),
  }));
}
