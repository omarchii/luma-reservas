import { and, eq, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { classSession, scheduleSlot, scheduleVersion } from '@/db/schema';
import { studioDate } from '@/lib/booking/time';
import { TURNOS, type Turno } from '@/lib/booking/turno';
import { DIAS } from '@/lib/equipo/horario';
import { UserFacingError } from '@/lib/errors';
import { joinEs } from '@/lib/text';

/*
 * Lo que impide quitar del equipo a una coach (caso 8 de Fable de la 2b, decidido por el usuario el 2026-12-08): un turno
 * del horario de siempre que vale hoy o más adelante, o clases en pie que aún no terminan. Primero se cambia quién las da.
 */

const PLURAL: Record<Turno, string> = { manana: 'las mañanas', tarde: 'las tardes' };

/** «de lunes a jueves» si son tres o más seguidos; si no, «del lunes y miércoles». */
function dias(weekdays: number[]): string {
  const w = [...weekdays].sort((a, b) => a - b);
  const seguidos = w.every((d, i) => i === 0 || d === w[i - 1] + 1);
  if (w.length >= 3 && seguidos) return `de ${DIAS[w[0]]} a ${DIAS[w.at(-1)!]}`;
  return `del ${joinEs(w.map((d) => DIAS[d]))}`;
}

/**
 * Los turnos que da en el horario de siempre: en cada día y turno, la versión que vale hoy y las que vienen. Solo horas
 * activas (una apagada no crea clases). Vacío si no da ninguno.
 */
export async function turnosQueDa(db: DbOrTx, coachId: string, now: Date): Promise<{ weekday: number; turno: Turno }[]> {
  const today = studioDate(now);
  const versiones = await db
    .select({ weekday: scheduleVersion.weekday, turno: scheduleVersion.turno, desde: scheduleVersion.desde, suya: sql<boolean>`bool_or(${scheduleSlot.coachId} = ${coachId} and ${scheduleSlot.active})` })
    .from(scheduleVersion)
    .leftJoin(scheduleSlot, eq(scheduleSlot.versionId, scheduleVersion.id))
    .groupBy(scheduleVersion.id);
  const out: { weekday: number; turno: Turno }[] = [];
  for (let weekday = 0; weekday < 7; weekday++) {
    for (const turno of TURNOS) {
      const delTurno = versiones.filter((v) => v.weekday === weekday && v.turno === turno);
      // La que vale hoy: la de `desde` más alto que no pasa de hoy. Las de antes ya no cuentan.
      const vigente = delTurno.filter((v) => v.desde <= today).reduce<string | null>((m, v) => (m === null || v.desde > m ? v.desde : m), null);
      if (delTurno.some((v) => v.suya && (v.desde > today || v.desde === vigente))) out.push({ weekday, turno });
    }
  }
  return out;
}

/** Cuántas clases en pie tiene que aún no terminan (también la que está dando: sin ficha no podría pasar lista). */
export async function clasesPorDar(db: DbOrTx, coachId: string, now: Date): Promise<number> {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(classSession)
    .where(
      and(
        eq(classSession.coachId, coachId),
        eq(classSession.status, 'programada'),
        sql`${classSession.startsAt} + ${classSession.durationMinutes} * interval '1 minute' > ${now.toISOString()}::timestamptz`,
      ),
    );
  return r?.n ?? 0;
}

/** «Da las tardes de lunes a jueves: elige quién las da primero.» */
export function mensajeTurnos(turnos: { weekday: number; turno: Turno }[]): string {
  const partes = TURNOS.flatMap((turno) => {
    const w = turnos.filter((t) => t.turno === turno).map((t) => t.weekday);
    return w.length ? [`${PLURAL[turno]} ${dias(w)}`] : [];
  });
  return `Da ${joinEs(partes)}: elige quién las da primero.`;
}

/**
 * Lo mismo para quitarla del equipo y para cambiarla a otro tipo de ficha: si da un turno o tiene clases por dar, el error
 * dice qué. Se llama con el candado del horario ya tomado y la ficha bloqueada.
 */
export async function revisarQueNoDeClases(db: DbOrTx, coachId: string, now: Date): Promise<void> {
  const turnos = await turnosQueDa(db, coachId, now);
  if (turnos.length > 0) throw new UserFacingError(mensajeTurnos(turnos));
  const clases = await clasesPorDar(db, coachId, now);
  if (clases > 0) throw new UserFacingError(mensajeClases(clases));
}

/** «Tiene 3 clases por dar: cámbialas de coach primero.» */
export const mensajeClases = (n: number) => (n === 1 ? 'Tiene 1 clase por dar: cámbiala de coach primero.' : `Tiene ${n} clases por dar: cámbialas de coach primero.`);
