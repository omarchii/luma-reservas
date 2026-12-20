import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { classSession, scheduleSlot, scheduleVersion, teamMember } from '@/db/schema';
import { generateSessionsIfDue } from '@/lib/booking/clock';
import type { Turno } from '@/lib/booking/turno';
import { at, makeStudio, type Studio } from './booking';

/** La versión «desde siempre» que la migración les da a las horas de antes. */
export const SIEMPRE = '2000-01-01';
/** Lunes 7 de diciembre de 2026, 10:00 AM en Cancún. */
export const LUNES = at('2026-12-07', '10:00');

/** Una versión de un turno con sus horas (sin horas, quita el turno), como la guardaría `guardarHorario`. */
export async function version(
  db: Db,
  v: { weekday: number; turno: Turno; desde: string; horas: string[]; coachId: string; durationMinutes?: number },
): Promise<string> {
  const [row] = await db.insert(scheduleVersion).values({ weekday: v.weekday, turno: v.turno, desde: v.desde }).returning({ id: scheduleVersion.id });
  if (v.horas.length > 0) {
    await db
      .insert(scheduleSlot)
      .values(v.horas.map((startTime) => ({ versionId: row.id, weekday: v.weekday, startTime, coachId: v.coachId, durationMinutes: v.durationMinutes ?? 50 })));
  }
  return row.id;
}

export type Semana = { studio: Studio; jose: string; andy: string; ross: string; ximena: string; ida: string };

/**
 * El estudio de las pruebas del horario. Dan clases Gaby (de `makeStudio`), José, Andy y Ross; Ximena es fundadora e Ida
 * ya no está. Lunes: Ross a las 8 y 9 AM, José a las 6, 7 y 8 PM; miércoles: José a las 6 y 7 PM. El reloj corre el lunes
 * 7 a las 10:00 y crea del 7 al 21 (`abreDias` 7 + 7): el lunes 7 solo la tarde (la mañana ya pasó), los lunes 14 y 21
 * completos y los miércoles 9 y 16.
 */
export async function semanaDePrueba(db: Db): Promise<Semana> {
  const studio = await makeStudio(db);
  const [jose, andy, ross, ximena, ida] = await db
    .insert(teamMember)
    .values([
      { name: 'José', role: 'Instructor', kind: 'instructora', sortOrder: 2 },
      { name: 'Andy', role: 'Instructora', kind: 'instructora', sortOrder: 3 },
      { name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 4 },
      { name: 'Ximena', role: 'Co-Fundadora', kind: 'fundadora', sortOrder: 5 },
      { name: 'Ida', role: 'Instructora', kind: 'instructora', sortOrder: 6, removedAt: LUNES },
    ])
    .returning({ id: teamMember.id });
  await version(db, { weekday: 0, turno: 'manana', desde: SIEMPRE, horas: ['08:00', '09:00'], coachId: ross.id });
  await version(db, { weekday: 0, turno: 'tarde', desde: SIEMPRE, horas: ['18:00', '19:00', '20:00'], coachId: jose.id });
  await version(db, { weekday: 2, turno: 'tarde', desde: SIEMPRE, horas: ['18:00', '19:00'], coachId: jose.id });
  await generateSessionsIfDue(db, LUNES);
  return { studio, jose: jose.id, andy: andy.id, ross: ross.id, ximena: ximena.id, ida: ida.id };
}

/** La clase de esa fecha y hora (la que está en pie, si a esa hora también hay una cancelada). */
export async function claseEn(db: Db, fecha: string, time: string) {
  const rows = await db.select().from(classSession).where(eq(classSession.startsAt, at(fecha, time)));
  const c = rows.find((r) => r.status === 'programada') ?? rows[0];
  if (!c) throw new Error(`No hay clase el ${fecha} a las ${time}`);
  return c;
}

/** Las horas de un turno con su coach, como las manda la hoja del turno (F3): `de(jose, ['18:00', '19:00'])`. */
export const de = (coachId: string, horas: readonly string[]) => horas.map((hora) => ({ hora, coachId }));
