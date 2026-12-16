import { and, eq, gte } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { booking, classSession, creditMovement, reformer } from '@/db/schema';
import { ClassFullError, PlaceTakenError, loadPackages, usedThatDay } from '@/lib/booking/core';
import { cancelKind, cancelarHorasEn, faltanMenos, fueraDelPaquete, movidaDespues } from '@/lib/booking/decide';
import { diasQueVe, diasQueVeAntes } from '@/lib/booking/dias-abiertos';
import { fechasEnFila, paquetesAlSoltar } from '@/lib/booking/fila';
import { YA_LLEGASTE_CAMBIAR, moveBooking, type MoveResult } from '@/lib/booking/move';
import { getBookingRules } from '@/lib/booking/rules';
import { studioDate, studioTime } from '@/lib/booking/time';
import { isUuid, parseInput } from '@/lib/validation';

/** Lo que necesita el horario con «Elige tu nueva clase» encima. */
export type Cambio = {
  bookingId: string;
  /** La clase que deja. */
  desde: { classId: string; date: string; time: string; reformer: number };
  /** Si ya no se puede cambiar, por qué (regla 5). */
  cerrado: string | null;
  /** Las fechas que ve en el horario (de hoy a hoy + `abreDias`, más los días abiertos antes) en que una clase se puede tomar de alguno de sus paquetes (regla 5). */
  fechas: string[];
  /** Las fechas del horario que no le sirven, con el texto que se le enseña al tocarlas (H10). Vacío si `cerrado`. */
  fuera: Record<string, string>;
  /** El texto genérico de `fueraDelPaquete` para una fecha que no está en `fuera` («tus paquetes» si tiene varios). Vacío si `cerrado`. */
  fueraOtra: string;
};

/** El cambio de una reserva suya en pie, o null si no es suya o ya no está en pie. */
export async function loadCambio(db: DbOrTx, studentId: string, bookingId: string, now: Date): Promise<Cambio | null> {
  if (!isUuid(bookingId)) return null;
  const [row] = await db
    .select({
      classId: classSession.id,
      date: classSession.localDate,
      startsAt: classSession.startsAt,
      movedAt: classSession.movedAt,
      reformer: reformer.number,
      packageId: booking.packageId,
      bookedAt: booking.createdAt,
      attendance: booking.attendance,
    })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .innerJoin(reformer, eq(reformer.id, booking.reformerId))
    .where(and(eq(booking.id, bookingId), eq(booking.studentId, studentId), eq(booking.status, 'reservada'), eq(classSession.status, 'programada')));
  if (!row) return null;
  const rules = await getBookingRules(db);
  const desde = { classId: row.classId, date: row.date, time: studioTime(row.startsAt), reformer: row.reformer };
  // Lo mismo que `moveBooking`: si el estudio la movió después de que reservó, se cambia sin costo hasta que empieza.
  const movida = movidaDespues(row, { createdAt: row.bookedAt });
  const kind = cancelKind(row.startsAt, now, rules, movida);
  // Marcada como que llegó y sin clase movida por el estudio, tampoco (2026-12-08); como allá, ese porqué va antes que las horas.
  const llego = row.attendance === 'llego' && !movida;
  if (kind !== 'a_tiempo' || llego) {
    const cerrado =
      kind === 'ya_empezo'
        ? 'Esta clase ya empezó.'
        : llego
          ? YA_LLEGASTE_CAMBIAR
          : `${faltanMenos(cancelarHorasEn(rules, now))} para tu clase, así que ya no se puede cambiar.`;
    return { bookingId, desde, cerrado, fechas: [], fuera: {}, fueraOtra: '' };
  }
  const packages = await loadPackages(db, studentId);
  const today = studioDate(now);
  // Como quedarían sus paquetes al soltar la vieja (regla 5, cambiada el 2026-12-04): lo mismo que hace `moveBooking`.
  const sueltos = paquetesAlSoltar(packages, { packageId: row.packageId, date: row.date }, today, await fechasEnFila(db, studentId, packages, today));
  const fechas: string[] = [];
  const fuera: Record<string, string> = {};
  // Los días que ve en el horario: de hoy a hoy + `abreDias`, los que el equipo abrió antes (plan de la 2b, tarea 3) y los que
  // traen una clase abierta sola (F1; de ese día solo esa clase se reserva: `assertBookable` en `moveBooking`).
  for (const date of diasQueVe(today, rules, await diasQueVeAntes(db, today))) {
    const motivo = fueraDelPaquete(sueltos, date, await usedThatDay(db, studentId, date, rules, bookingId), rules, today);
    if (motivo === null) fechas.push(date);
    else fuera[date] = motivo;
  }
  // El mismo criterio que `fueraDelPaquete` para decir «tu paquete» o «tus paquetes».
  const varios = sueltos.filter((p) => p.expiresOn >= today).length > 1;
  const fueraOtra = `Esa clase queda fuera de ${varios ? 'tus paquetes' : 'tu paquete'}. Elige otra fecha.`;
  return { bookingId, desde, cerrado: null, fechas, fuera, fueraOtra };
}

/**
 * La pantalla del lugar (tarea 14) se vuelve a pedir al cambiarse (`refresh()` de la acción), cuando la reserva vieja ya
 * no está en pie y `loadCambio` da null. Si la vieja es suya y `moveBooking` la cambió a `classId` (la vieja cancelada y
 * la nueva nacida de ese cambio, en pie), se cambió a esa clase: da la clase que dejó, para que la pantalla siga igual («Me quedo con el 5», otro lugar) en vez de
 * mandarla a Mis clases a media pantalla. Si no, null.
 */
export async function loadCambioHecho(db: DbOrTx, studentId: string, bookingId: string, classId: string): Promise<Cambio['desde'] | null> {
  if (!isUuid(bookingId) || !isUuid(classId)) return null;
  const [old] = await db
    .select({ classId: classSession.id, date: classSession.localDate, startsAt: classSession.startsAt, reformer: reformer.number, status: booking.status, cancelledAt: booking.cancelledAt })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .innerJoin(reformer, eq(reformer.id, booking.reformerId))
    .where(and(eq(booking.id, bookingId), eq(booking.studentId, studentId)));
  if (!old || old.status !== 'cancelada' || !old.cancelledAt) return null;
  // Lo que deja `moveBooking`: la nueva nace en el mismo momento en que se cancela la vieja y su movimiento dice «cambio».
  // Así no cuenta cancelarla y reservar esa clase aparte, ni haberla tenido de antes.
  const [nueva] = await db
    .select({ id: booking.id })
    .from(booking)
    .innerJoin(creditMovement, and(eq(creditMovement.bookingId, booking.id), eq(creditMovement.reason, 'cambio')))
    .where(and(eq(booking.studentId, studentId), eq(booking.classId, classId), eq(booking.status, 'reservada'), gte(booking.createdAt, old.cancelledAt)));
  if (!nueva) return null;
  return { classId: old.classId, date: old.date, time: studioTime(old.startsAt), reformer: old.reformer };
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

/**
 * `hecho`: ya está en la nueva (`bookingId` es su reserva nueva, para cambiar de lugar ahí mismo). `ganado` es el lugar que
 * pidió y alguien tomó antes: el cambio se hizo con el sugerido (H10); null si le tocó el que pidió. `paquete`: de qué
 * paquete salió la nueva (`MoveResult`); con `'siguiente'` el aviso dice «Se toma de tu siguiente paquete.».
 * `tomado`: la nueva se llenó (`llena`) o el lugar que mandó no es un reformer en uso; se queda con la que tenía.
 */
export type CambiarClaseResult =
  | { kind: 'hecho'; bookingId: string; classId: string; date: string; time: string; reformerNumber: number; ganado: number | null; paquete: MoveResult['paquete'] }
  | { kind: 'tomado'; llena: boolean };

/** El número de un reformer en uso, o null si ese id no es uno. */
async function numeroEnUso(db: DbOrTx, reformerId: string): Promise<number | null> {
  if (!isUuid(reformerId)) return null;
  const [r] = await db.select({ number: reformer.number }).from(reformer).where(and(eq(reformer.id, reformerId), eq(reformer.inUse, true)));
  return r?.number ?? null;
}

/**
 * «Cambiar a esta clase · lugar N». Las reglas son las de `moveBooking`. Si alguien le gana ese reformer, se intenta
 * otra vez con el sugerido (H10): la clase que eligió importa más que el lugar, y lo puede cambiar después.
 */
export async function cambiarClase(db: Db, studentId: string, raw: unknown, now: Date): Promise<CambiarClaseResult> {
  const input = parseInput(cambiarSchema, raw);
  const mover = (reformerId: string | undefined) =>
    moveBooking(db, { kind: 'alumna', id: studentId }, { studentId, bookingId: input.bookingId, toClassId: input.toClassId, reformerId }, now);
  try {
    let ganado: number | null = null;
    let r: MoveResult;
    try {
      r = await mover(input.reformerId);
    } catch (err) {
      if (!(err instanceof PlaceTakenError) || !input.reformerId) throw err;
      ganado = await numeroEnUso(db, input.reformerId);
      // Un id que no es un reformer en uso: nadie se lo ganó (la pantalla nunca lo manda). Como antes.
      if (ganado === null) throw err;
      r = await mover(undefined);
    }
    const [to] = await db.select({ date: classSession.localDate, startsAt: classSession.startsAt }).from(classSession).where(eq(classSession.id, input.toClassId));
    return { kind: 'hecho', bookingId: r.bookingId, classId: input.toClassId, date: to.date, time: studioTime(to.startsAt), reformerNumber: r.reformerNumber, ganado, paquete: r.paquete };
  } catch (err) {
    if (err instanceof ClassFullError) return { kind: 'tomado', llena: true };
    if (err instanceof PlaceTakenError) return { kind: 'tomado', llena: false };
    throw err;
  }
}
