import { and, asc, desc, eq, inArray, lte } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { scheduleSlot, scheduleVersion } from '@/db/schema';
import { addDays, weekdayOf } from './time';
import { TURNOS, type Turno } from './turno';

/** Una hora del horario de siempre que vale en una fecha, con la versión de la que sale. */
export type SlotVigente = { slotId: string; versionId: string; weekday: number; turno: Turno; startTime: string; coachId: string; durationMinutes: number };

/**
 * Por fecha, de `desde` a `hasta` (las dos incluidas), las horas del horario de siempre que le tocan. Para cada turno de su
 * día de la semana vale la versión con el `desde` más alto que no pasa de la fecha (plan de la 2b, decisión 3); una versión
 * sin horas quita el turno desde su fecha. Solo horas activas, en orden de hora. Cada fecha del rango trae su lista (vacía
 * si ese día no hay clases); con `desde` después de `hasta`, el mapa va vacío.
 */
export async function horasPara(db: DbOrTx, desde: string, hasta: string): Promise<Map<string, SlotVigente[]>> {
  const out = new Map<string, SlotVigente[]>();
  if (desde > hasta) return out;
  // Del `desde` más alto al más bajo: para cada fecha, la primera que ya empezó es la que vale.
  const versiones = await db
    .select({ id: scheduleVersion.id, weekday: scheduleVersion.weekday, turno: scheduleVersion.turno, desde: scheduleVersion.desde })
    .from(scheduleVersion)
    .where(lte(scheduleVersion.desde, hasta))
    .orderBy(desc(scheduleVersion.desde));
  const horas =
    versiones.length === 0
      ? []
      : await db
          .select({ id: scheduleSlot.id, versionId: scheduleSlot.versionId, startTime: scheduleSlot.startTime, coachId: scheduleSlot.coachId, durationMinutes: scheduleSlot.durationMinutes })
          .from(scheduleSlot)
          .where(
            and(
              eq(scheduleSlot.active, true),
              inArray(
                scheduleSlot.versionId,
                versiones.map((v) => v.id),
              ),
            ),
          )
          .orderBy(asc(scheduleSlot.startTime));
  const deVersion = new Map<string, typeof horas>();
  for (const h of horas) deVersion.set(h.versionId, [...(deVersion.get(h.versionId) ?? []), h]);
  for (let fecha = desde; fecha <= hasta; fecha = addDays(fecha, 1)) {
    const weekday = weekdayOf(fecha);
    const lista: SlotVigente[] = [];
    for (const turno of TURNOS) {
      const v = versiones.find((x) => x.weekday === weekday && x.turno === turno && x.desde <= fecha);
      if (!v) continue;
      for (const h of deVersion.get(v.id) ?? []) {
        lista.push({ slotId: h.id, versionId: v.id, weekday, turno, startTime: h.startTime, coachId: h.coachId, durationMinutes: h.durationMinutes });
      }
    }
    lista.sort((a, b) => a.startTime.localeCompare(b.startTime));
    out.set(fecha, lista);
  }
  return out;
}
