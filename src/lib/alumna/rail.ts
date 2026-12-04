import { and, asc, eq, gt, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, reformer } from '@/db/schema';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, studioDate, studioTime } from '@/lib/booking/time';
import type { PhotoStorage } from '@/lib/photos/storage';
import { metasDe } from './camino';
import { coachViews, dayParts, type CoachView, type DayParts } from './horario';

/*
 * La columna derecha del horario en computadora, con cuenta (lectura 16 del plan del 2c). Solo lee.
 * Las clases tomadas se cuentan como en `clock.ts` (las metas de la regla 12): reservas en estado `tomada`.
 */

export type Proxima = { classId: string; day: DayParts; time: string; coach: CoachView; reformer: number };
export type Rail = { proxima: Proxima | null; /** Las demás que tiene esta semana (hoy a 6 días). */ mas: number; tomadas: number; metas: number[] };

/** Abajo de las metas (`camino2c` de mas-2c.js; lectura 31). */
export function caminoTexto(tomadas: number, metas: number[]): string {
  const { siguiente, faltan } = metasDe(tomadas, metas);
  const ultima = metas.at(-1)!;
  if (siguiente === null) return tomadas === ultima ? `¡Llegaste a ${ultima} clases! ¡Qué constancia!` : `Más de ${ultima} clases. ¡Qué constancia!`;
  if (metas.includes(tomadas)) return `¡Llegaste a ${tomadas} ${tomadas === 1 ? 'clase' : 'clases'}! Tu siguiente meta: ${siguiente}.`;
  const faltanTxt = faltan === 1 ? 'Te falta 1' : `Te faltan ${faltan}`;
  return tomadas === 0 ? `${faltanTxt} para llegar a tu primera meta.` : `${faltanTxt} para llegar a ${siguiente}.`;
}

/** Su próxima clase y cuántas más tiene esta semana (lo que usan la columna del horario y Tu cuenta). */
export async function loadProxima(db: DbOrTx, studentId: string, now: Date, opts: { storage?: Pick<PhotoStorage, 'url'> } = {}): Promise<Pick<Rail, 'proxima' | 'mas'>> {
  const today = studioDate(now);
  const proximas = await db
    .select({ classId: classSession.id, localDate: classSession.localDate, startsAt: classSession.startsAt, coachId: classSession.coachId, number: reformer.number })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .innerJoin(reformer, eq(reformer.id, booking.reformerId))
    .where(and(eq(booking.studentId, studentId), eq(booking.status, 'reservada'), gt(classSession.startsAt, now)))
    .orderBy(asc(classSession.startsAt));
  const first = proximas[0];
  if (!first) return { proxima: null, mas: 0 };
  const finSemana = addDays(today, 6);
  const semana = proximas.filter((p) => p.localDate <= finSemana).length;
  const [coach] = await coachViews(db, [first.coachId], opts.storage);
  return {
    proxima: { classId: first.classId, day: dayParts(first.localDate, today), time: studioTime(first.startsAt), coach, reformer: first.number },
    mas: Math.max(0, semana - (first.localDate <= finSemana ? 1 : 0)),
  };
}

/** Lo de la columna derecha del horario en computadora (`railPc` del diseño). */
export async function loadRail(db: DbOrTx, studentId: string, now: Date, opts: { storage?: Pick<PhotoStorage, 'url'> } = {}): Promise<Rail> {
  const rules = await getBookingRules(db);
  const { proxima, mas } = await loadProxima(db, studentId, now, opts);
  const [{ tomadas }] = await db
    .select({ tomadas: sql<number>`count(*)::int` })
    .from(booking)
    .where(and(eq(booking.studentId, studentId), eq(booking.status, 'tomada')));
  return { proxima, mas, tomadas, metas: rules.metas };
}
