import { and, eq, gte, lte } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { classSession } from '@/db/schema';
import { addDays, studioDate, studioTime, weekdayOf } from '@/lib/booking/time';
import type { Equipo } from '../acceso';
import type { DiaCoach } from './textos';

/** El corte de mañana y tarde es el de la app de la alumna (`turnoOf`, `src/lib/alumna/horario.ts`): antes de las 14:00. */
const deManana = (hhmm: string) => Number(hhmm.slice(0, 2)) < 14;

/**
 * Su semana de calendario, de lunes a domingo (con los días que ya pasaron), solo con `clases.ver_propias`; null sin
 * ese permiso. Solo sus clases y sin las canceladas. Una sola consulta.
 */
export async function leerSemanaCoach(db: DbOrTx, e: Equipo, now: Date): Promise<DiaCoach[] | null> {
  if (!e.permissions.has('clases.ver_propias')) return null;
  const hoy = studioDate(now);
  const lunes = addDays(hoy, -weekdayOf(hoy));
  const dias = Array.from({ length: 7 }, (_, i) => addDays(lunes, i));
  const rows = e.coachId
    ? await db
        .select({ localDate: classSession.localDate, startsAt: classSession.startsAt })
        .from(classSession)
        .where(and(eq(classSession.coachId, e.coachId), eq(classSession.status, 'programada'), gte(classSession.localDate, dias[0]), lte(classSession.localDate, dias[6])))
    : [];
  return dias.map((dia) => {
    const horas = rows.filter((r) => r.localDate === dia).map((r) => studioTime(r.startsAt));
    return { dia, hoy: dia === hoy, manana: horas.filter(deManana).length, tarde: horas.filter((t) => !deManana(t)).length };
  });
}
