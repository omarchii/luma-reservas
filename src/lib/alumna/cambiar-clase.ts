import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { booking, classSession, reformer } from '@/db/schema';
import { ClassFullError, PlaceTakenError, loadPackages, usedThatDay } from '@/lib/booking/core';
import { cancelKind, fitsSamePackage } from '@/lib/booking/decide';
import { moveBooking } from '@/lib/booking/move';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, studioDate, studioTime } from '@/lib/booking/time';
import { isUuid, parseInput } from '@/lib/validation';

/** Lo que necesita el horario con «Elige tu nueva clase» encima. */
export type Cambio = {
  bookingId: string;
  /** La clase que deja. */
  desde: { classId: string; date: string; time: string; reformer: number };
  /** Si ya no se puede cambiar, por qué (regla 5). */
  cerrado: string | null;
  /** Las fechas del horario (de hoy a hoy + `abreDias`) en que una clase cabe en el mismo paquete. */
  fechas: string[];
};

/** El cambio de una reserva suya en pie, o null si no es suya o ya no está en pie. */
export async function loadCambio(db: DbOrTx, studentId: string, bookingId: string, now: Date): Promise<Cambio | null> {
  if (!isUuid(bookingId)) return null;
  const [row] = await db
    .select({ classId: classSession.id, date: classSession.localDate, startsAt: classSession.startsAt, reformer: reformer.number, packageId: booking.packageId })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .innerJoin(reformer, eq(reformer.id, booking.reformerId))
    .where(and(eq(booking.id, bookingId), eq(booking.studentId, studentId), eq(booking.status, 'reservada'), eq(classSession.status, 'programada')));
  if (!row) return null;
  const rules = await getBookingRules(db);
  const desde = { classId: row.classId, date: row.date, time: studioTime(row.startsAt), reformer: row.reformer };
  const kind = cancelKind(row.startsAt, now, rules);
  if (kind !== 'a_tiempo') {
    const cerrado = kind === 'ya_empezo' ? 'Esta clase ya empezó.' : `Faltan menos de ${rules.cancelarHoras} horas para tu clase, así que ya no se puede cambiar.`;
    return { bookingId, desde, cerrado, fechas: [] };
  }
  const packages = await loadPackages(db, studentId);
  const today = studioDate(now);
  const fechas: string[] = [];
  for (let i = 0; i <= rules.abreDias; i++) {
    const date = addDays(today, i);
    if (fitsSamePackage(packages, row.packageId, date, await usedThatDay(db, studentId, date, rules, bookingId), rules)) fechas.push(date);
  }
  return { bookingId, desde, cerrado: null, fechas };
}

// Todo con su mensaje en español: lo que diga zod le llega a la alumna tal cual (`parseInput`), como en `reservar.ts`.
const cambiarSchema = z.object(
  {
    bookingId: z.string({ error: 'No encontramos esa reserva.' }).min(1, 'No encontramos esa reserva.'),
    toClassId: z.string({ error: 'Elige tu nueva clase.' }).min(1, 'Elige tu nueva clase.'),
    reformerId: z.string({ error: 'Elige un lugar.' }).min(1, 'Elige un lugar.').optional(),
  },
  { error: 'Elige tu nueva clase.' },
);

/** `tomado`: la nueva se llenó (`llena`) o le ganaron ese reformer; se queda con la que tenía. */
export type CambiarClaseResult = { kind: 'hecho'; classId: string; date: string; time: string; reformerNumber: number } | { kind: 'tomado'; llena: boolean };

/** «Cambiar a esta clase · lugar N». Las reglas son las del 2a (`moveBooking`). */
export async function cambiarClase(db: Db, studentId: string, raw: unknown, now: Date): Promise<CambiarClaseResult> {
  const input = parseInput(cambiarSchema, raw);
  try {
    const r = await moveBooking(db, { kind: 'alumna', id: studentId }, { studentId, ...input }, now);
    const [to] = await db.select({ date: classSession.localDate, startsAt: classSession.startsAt }).from(classSession).where(eq(classSession.id, input.toClassId));
    return { kind: 'hecho', classId: input.toClassId, date: to.date, time: studioTime(to.startsAt), reformerNumber: r.reformerNumber };
  } catch (err) {
    if (err instanceof ClassFullError) return { kind: 'tomado', llena: true };
    if (err instanceof PlaceTakenError) return { kind: 'tomado', llena: false };
    throw err;
  }
}
